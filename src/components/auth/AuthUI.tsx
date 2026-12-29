"use client";

import { ReactNode, useState } from "react";
import { useRouter } from "next/navigation";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Eye } from "lucide-react";
import type { SessionResource } from "@clerk/nextjs/types";
import Logo from "@/components/Logo";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";

export const inputClass =
  "w-full rounded-lg bg-surface-container-high text-foreground placeholder:text-muted-foreground/50 px-3.5 py-2 text-sm outline-none ring-1 ring-border hover:ring-outline focus:ring-primary transition-all";

const submitClass =
  "w-full rounded-lg bg-primary text-primary-foreground font-bold text-sm px-4 py-2 hover:bg-primary/80 transition-all duration-200 text-center disabled:opacity-50 disabled:pointer-events-none";

export function AuthCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-center min-h-[70vh]">
      <div className="w-full max-w-sm">
        <div className="w-full space-y-6 rounded-xl bg-surface-container border border-border px-8 py-10 shadow-lg">
          <header className="text-center">
            <Logo className="w-10 h-10 mx-auto mb-4" />
            <h1 className="text-xl font-black tracking-tight text-foreground uppercase">
              {title}
            </h1>
          </header>
          {children}
        </div>
      </div>
    </div>
  );
}

export function ErrorText({
  message,
  center,
}: {
  message?: string | null;
  center?: boolean;
}) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className={`block text-sm text-destructive${center ? " text-center" : ""}`}
    >
      {message}
    </p>
  );
}

type FieldError = { message: string; longMessage?: string } | null | undefined;

export const errorMessage = (error: FieldError) =>
  error?.longMessage ?? error?.message;

export function Field({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: FieldError;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
      </label>
      {children}
      <ErrorText message={errorMessage(error)} />
    </div>
  );
}

export function PasswordInput({
  id,
  name,
  placeholder = "Password",
  autoComplete,
}: {
  id: string;
  name: string;
  placeholder?: string;
  autoComplete: "current-password" | "new-password";
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        required
        placeholder={placeholder}
        autoComplete={autoComplete}
        className={inputClass}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute top-2 right-3 text-muted-foreground hover:text-foreground transition-colors"
      >
        <Eye size={18} />
      </button>
    </div>
  );
}

export function CodeInput({
  value,
  onChange,
  onComplete,
}: {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
}) {
  return (
    <div className="flex justify-center">
      <InputOTP
        maxLength={6}
        pattern={REGEXP_ONLY_DIGITS}
        value={value}
        onChange={onChange}
        onComplete={onComplete}
        autoComplete="one-time-code"
      >
        <InputOTPGroup className="gap-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <InputOTPSlot
              key={i}
              index={i}
              className="size-11 rounded-lg border border-border first:rounded-lg last:rounded-lg bg-surface-container-high text-base font-semibold text-foreground shadow-none ring-primary"
            />
          ))}
        </InputOTPGroup>
      </InputOTP>
    </div>
  );
}

export function SubmitButton({
  pending,
  onClick,
  children,
}: {
  pending: boolean;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      onClick={onClick}
      disabled={pending}
      className={submitClass}
    >
      {children}
    </button>
  );
}

/**
 * Returns the `navigate` callback for `signIn.finalize()` / `signUp.finalize()`.
 * `decorateUrl` may return an absolute URL (Safari ITP cookie refresh), which
 * needs a full page load instead of a client-side push.
 */
export function useFinalizeNavigate(destination = "/") {
  const router = useRouter();
  return async ({
    session,
    decorateUrl,
  }: {
    session: SessionResource;
    decorateUrl: (url: string) => string;
  }) => {
    if (session.currentTask) {
      console.warn("Unhandled Clerk session task:", session.currentTask.key);
    }
    const url = decorateUrl(destination);
    if (url.startsWith("http")) {
      window.location.href = url;
    } else {
      router.push(url);
    }
  };
}
