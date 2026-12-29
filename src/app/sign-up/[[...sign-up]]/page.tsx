"use client";

import Link from "next/link";
import { useState } from "react";
import { useSignUp } from "@clerk/nextjs";
import {
  AuthCard,
  CodeInput,
  ErrorText,
  Field,
  PasswordInput,
  SubmitButton,
  errorMessage,
  inputClass,
  useFinalizeNavigate,
} from "@/components/auth/AuthUI";

function SignInLink() {
  return (
    <p className="text-center text-sm text-muted-foreground">
      Already have an account?{" "}
      <Link
        href="/sign-in"
        className="text-primary hover:text-primary/80 transition-colors font-medium"
      >
        Sign in
      </Link>
    </p>
  );
}

export default function SignUpPage() {
  const { signUp, errors, fetchStatus } = useSignUp();
  const navigate = useFinalizeNavigate("/");
  const [code, setCode] = useState("");

  if (!signUp) return null;

  const pending = fetchStatus === "fetching";
  const globalError = errorMessage(errors.global?.[0]);

  async function finishIfComplete() {
    if (signUp?.status === "complete") await signUp.finalize({ navigate });
  }

  async function handleStart(formData: FormData) {
    if (!signUp) return;
    const { error } = await signUp.password({
      username: String(formData.get("username") ?? ""),
      emailAddress: String(formData.get("emailAddress") ?? ""),
      password: String(formData.get("password") ?? ""),
    });
    if (error) return;
    if (signUp.unverifiedFields.includes("email_address")) {
      await signUp.verifications.sendEmailCode();
    }
    await finishIfComplete();
  }

  async function handleVerify(value: string) {
    if (!signUp) return;
    const { error } = await signUp.verifications.verifyEmailCode({
      code: value,
    });
    if (error) return;
    await finishIfComplete();
  }

  async function handleContinue(formData: FormData) {
    if (!signUp) return;
    const { error } = await signUp.update({
      username: String(formData.get("username") ?? ""),
    });
    if (error) return;
    await finishIfComplete();
  }

  // Step 2: email verification
  if (signUp.unverifiedFields.includes("email_address")) {
    return (
      <AuthCard title="Verify your email">
        <ErrorText message={globalError} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleVerify(code);
          }}
          className="space-y-4"
        >
          <p className="text-sm text-muted-foreground text-center">
            Enter the code sent to your email address.
          </p>
          <CodeInput
            value={code}
            onChange={setCode}
            onComplete={handleVerify}
          />
          <ErrorText message={errorMessage(errors.fields.code)} center />
          <SubmitButton pending={pending}>Verify</SubmitButton>
        </form>
        <p className="text-center text-sm text-muted-foreground">
          <button
            type="button"
            onClick={() => signUp.verifications.sendEmailCode()}
            disabled={pending}
            className="text-primary hover:text-primary/80 transition-colors"
          >
            Resend code
          </button>
        </p>
        <SignInLink />
      </AuthCard>
    );
  }

  // Step 3: username still missing (e.g. it was rejected after verification)
  if (
    signUp.status === "missing_requirements" &&
    signUp.missingFields.includes("username")
  ) {
    return (
      <AuthCard title="Almost there">
        <ErrorText message={globalError} />
        <form action={handleContinue} className="space-y-6">
          <Field id="username" label="Username" error={errors.fields.username}>
            <input
              id="username"
              name="username"
              type="text"
              required
              autoComplete="username"
              placeholder="Username"
              className={inputClass}
            />
          </Field>
          <SubmitButton pending={pending}>Continue</SubmitButton>
        </form>
        <SignInLink />
      </AuthCard>
    );
  }

  // Step 1: registration
  return (
    <AuthCard title="Create an account">
      <ErrorText message={globalError} />
      <form action={handleStart} className="space-y-6">
        <div className="space-y-4">
          <Field id="username" label="Username" error={errors.fields.username}>
            <input
              id="username"
              name="username"
              type="text"
              required
              autoComplete="username"
              placeholder="Username"
              className={inputClass}
            />
          </Field>
          <Field
            id="emailAddress"
            label="Email"
            error={errors.fields.emailAddress}
          >
            <input
              id="emailAddress"
              name="emailAddress"
              type="email"
              required
              autoComplete="email"
              placeholder="Email"
              className={inputClass}
            />
          </Field>
          <Field id="password" label="Password" error={errors.fields.password}>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="new-password"
            />
          </Field>
        </div>
        {/* Required by Clerk bot protection in custom sign-up flows */}
        <div id="clerk-captcha" />
        <SubmitButton pending={pending}>Sign Up</SubmitButton>
      </form>
      <SignInLink />
    </AuthCard>
  );
}
