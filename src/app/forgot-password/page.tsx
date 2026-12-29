"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useSignIn } from "@clerk/nextjs";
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

type Step = "email" | "code" | "password";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { isSignedIn } = useAuth();
  const { signIn, errors, fetchStatus } = useSignIn();
  const navigate = useFinalizeNavigate("/");
  const [step, setStep] = useState<Step>("email");
  const [code, setCode] = useState("");

  useEffect(() => {
    if (isSignedIn) router.push("/");
  }, [isSignedIn, router]);

  if (!signIn) return null;

  const pending = fetchStatus === "fetching";
  const globalError = errorMessage(errors.global?.[0]);

  async function sendCode(formData: FormData) {
    if (!signIn) return;
    const { error: createError } = await signIn.create({
      identifier: String(formData.get("email") ?? ""),
    });
    if (createError) return;
    const { error } = await signIn.resetPasswordEmailCode.sendCode();
    if (!error) setStep("code");
  }

  async function verifyCode(value: string) {
    if (!signIn) return;
    const { error } = await signIn.resetPasswordEmailCode.verifyCode({
      code: value,
    });
    if (!error) setStep("password");
  }

  async function submitPassword(formData: FormData) {
    if (!signIn) return;
    const { error } = await signIn.resetPasswordEmailCode.submitPassword({
      password: String(formData.get("password") ?? ""),
    });
    if (error) return;
    if (signIn.status === "complete") await signIn.finalize({ navigate });
  }

  return (
    <AuthCard title="Forgot Password?">
      <ErrorText message={globalError} />

      {step === "email" && (
        <form action={sendCode} className="space-y-4">
          <Field
            id="email"
            label="Email address"
            error={errors.fields.identifier}
          >
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="john@doe.com"
              className={inputClass}
            />
          </Field>
          <SubmitButton pending={pending}>Send reset code</SubmitButton>
        </form>
      )}

      {step === "code" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            verifyCode(code);
          }}
          className="space-y-4"
        >
          <p className="text-sm text-muted-foreground text-center">
            Enter the reset code sent to your email address.
          </p>
          <CodeInput value={code} onChange={setCode} onComplete={verifyCode} />
          <ErrorText message={errorMessage(errors.fields.code)} center />
          <SubmitButton pending={pending}>Verify code</SubmitButton>
        </form>
      )}

      {step === "password" && signIn.status !== "needs_second_factor" && (
        <form action={submitPassword} className="space-y-4">
          <Field
            id="password"
            label="New password"
            error={errors.fields.password}
          >
            <PasswordInput
              id="password"
              name="password"
              placeholder="New password"
              autoComplete="new-password"
            />
          </Field>
          <SubmitButton pending={pending}>Reset password</SubmitButton>
        </form>
      )}

      {signIn.status === "needs_second_factor" && (
        <p className="text-sm text-muted-foreground text-center">
          Your password was reset. This account uses two-factor authentication,
          so{" "}
          <Link href="/sign-in" className="text-primary hover:text-primary/80">
            continue to verification
          </Link>{" "}
          to finish signing in.
        </p>
      )}
    </AuthCard>
  );
}
