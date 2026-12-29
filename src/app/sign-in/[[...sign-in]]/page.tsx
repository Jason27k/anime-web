"use client";

import Link from "next/link";
import { useState } from "react";
import { useSignIn } from "@clerk/nextjs";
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

type SecondFactor = "totp" | "email_code" | "phone_code";

export default function SignInPage() {
  const { signIn, errors, fetchStatus } = useSignIn();
  const navigate = useFinalizeNavigate("/");
  const [factor, setFactor] = useState<SecondFactor | null>(null);
  const [code, setCode] = useState("");
  const [unsupported, setUnsupported] = useState(false);

  if (!signIn) return null;

  const pending = fetchStatus === "fetching";
  const globalError = errorMessage(errors.global?.[0]);

  async function startSecondFactor() {
    if (!signIn) return;
    const supported = signIn.supportedSecondFactors.map((f) => f.strategy);
    if (supported.includes("totp")) {
      setFactor("totp");
    } else if (supported.includes("email_code")) {
      const { error } = await signIn.mfa.sendEmailCode();
      if (!error) setFactor("email_code");
    } else if (supported.includes("phone_code")) {
      const { error } = await signIn.mfa.sendPhoneCode();
      if (!error) setFactor("phone_code");
    } else {
      setUnsupported(true);
    }
  }

  async function handlePassword(formData: FormData) {
    if (!signIn) return;
    const { error } = await signIn.password({
      identifier: String(formData.get("identifier") ?? ""),
      password: String(formData.get("password") ?? ""),
    });
    if (error) return;

    if (signIn.status === "complete") {
      await signIn.finalize({ navigate });
    } else if (
      signIn.status === "needs_second_factor" ||
      signIn.status === "needs_client_trust"
    ) {
      await startSecondFactor();
    }
  }

  async function verifySecondFactor(value: string) {
    if (!signIn || !factor) return;
    const { error } =
      factor === "totp"
        ? await signIn.mfa.verifyTOTP({ code: value })
        : factor === "email_code"
          ? await signIn.mfa.verifyEmailCode({ code: value })
          : await signIn.mfa.verifyPhoneCode({ code: value });
    if (error) return;
    if (signIn.status === "complete") await signIn.finalize({ navigate });
  }

  async function startOver() {
    await signIn?.reset();
    setFactor(null);
    setUnsupported(false);
    setCode("");
  }

  const awaitingSecondFactor =
    signIn.status === "needs_second_factor" ||
    signIn.status === "needs_client_trust";

  if (awaitingSecondFactor) {
    return (
      <AuthCard title="Verify it's you">
        <ErrorText message={globalError} />
        {factor ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verifySecondFactor(code);
            }}
            className="space-y-4"
          >
            <p className="text-sm text-muted-foreground text-center">
              {factor === "totp"
                ? "Enter the code from your authenticator app."
                : factor === "email_code"
                  ? "Enter the code sent to your email address."
                  : "Enter the code sent to your phone."}
            </p>
            <CodeInput
              value={code}
              onChange={setCode}
              onComplete={verifySecondFactor}
            />
            <ErrorText message={errorMessage(errors.fields.code)} center />
            <SubmitButton pending={pending}>Verify</SubmitButton>
          </form>
        ) : unsupported ? (
          <p className="text-sm text-muted-foreground text-center">
            This account needs a verification method this page doesn&apos;t
            support yet.
          </p>
        ) : (
          <SubmitButton pending={pending} onClick={startSecondFactor}>
            Continue verification
          </SubmitButton>
        )}
        <p className="text-center text-sm text-muted-foreground">
          <button
            type="button"
            onClick={startOver}
            className="text-primary hover:text-primary/80 transition-colors"
          >
            Use a different account
          </button>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Sign in to AnimeTrove">
      <ErrorText message={globalError} />
      <form action={handlePassword} className="space-y-6">
        <div className="space-y-4">
          <Field
            id="identifier"
            label="Username or Email"
            error={errors.fields.identifier}
          >
            <input
              id="identifier"
              name="identifier"
              type="text"
              required
              autoComplete="username"
              placeholder="Username or email"
              className={inputClass}
            />
          </Field>
          <Field id="password" label="Password" error={errors.fields.password}>
            <PasswordInput
              id="password"
              name="password"
              autoComplete="current-password"
            />
          </Field>
        </div>
        <SubmitButton pending={pending}>Sign In</SubmitButton>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        <Link
          href="/forgot-password"
          className="text-primary hover:text-primary/80 transition-colors"
        >
          Forgot password?
        </Link>
      </p>
      <p className="text-center text-sm text-muted-foreground">
        No account?{" "}
        <Link
          href="/sign-up"
          className="text-primary hover:text-primary/80 transition-colors font-medium"
        >
          Create one
        </Link>
      </p>
    </AuthCard>
  );
}
