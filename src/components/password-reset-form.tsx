"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { requestPasswordReset, resetPassword } from "@/lib/auth-client";

const input =
  "mt-1.5 w-full rounded-xl border border-granite-200 bg-white px-4 py-2.5 outline-none focus:border-moss-500 focus:ring-2 focus:ring-moss-100";
const button = "w-full rounded-full bg-moss-600 py-3 font-semibold text-white hover:bg-moss-700 disabled:opacity-60";

/** "Lost your password?" Asks for the email and sends a reset link. */
export function LostPasswordForm() {
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email"));
    const res = await requestPasswordReset({ email, redirectTo: "/reset-password/" });
    setPending(false);
    // Same message whether or not the account exists, so emails can't be probed
    if (res.error && res.error.status !== 404) setError(res.error.message ?? "Something went wrong. Please try again.");
    else setSent(true);
  }

  if (sent) {
    return (
      <div role="status" className="space-y-4">
        <p className="rounded-lg bg-moss-50 px-4 py-3 text-sm text-moss-700">
          If an account exists for that email, a link to reset the password is on its way. Check your inbox (and the spam folder). The link
          expires in one hour.
        </p>
        <Link href="/sign-in/" className="block text-center text-sm font-semibold text-moss-700">
          ← Back to sign in
        </Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <p className="text-sm text-granite-600">Please enter your email address. You will receive a link to create a new password.</p>
      <label className="block text-sm font-medium">
        Email
        <input name="email" type="email" required autoComplete="email" className={input} />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}
      <button disabled={pending} className={button}>
        {pending ? "Please wait…" : "Get New Password"}
      </button>
      <Link href="/sign-in/" className="block text-center text-sm font-semibold text-moss-700">
        ← Back to sign in
      </Link>
    </form>
  );
}

/** The page the emailed link opens: choose a new password. */
export function ResetPasswordForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") ?? "";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(params.get("error") ? "This reset link is invalid or has expired." : null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const newPassword = String(form.get("password"));
    if (newPassword !== String(form.get("confirm"))) {
      setError("The passwords don't match.");
      return;
    }
    setPending(true);
    setError(null);
    const res = await resetPassword({ newPassword, token });
    setPending(false);
    if (res.error) {
      setError(res.error.code === "INVALID_TOKEN" ? "This reset link is invalid or has expired. Request a new one." : (res.error.message ?? "Something went wrong."));
      return;
    }
    setDone(true);
    setTimeout(() => router.push("/sign-in/"), 2500);
  }

  if (!token || (error && params.get("error"))) {
    return (
      <div className="space-y-4">
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          This reset link is invalid or has expired.
        </p>
        <Link href="/lost-password/" className="block text-center text-sm font-semibold text-moss-700">
          Request a new link
        </Link>
      </div>
    );
  }
  if (done) {
    return (
      <p role="status" className="rounded-lg bg-moss-50 px-4 py-3 text-sm text-moss-700">
        Your password has been reset. <Link href="/sign-in/" className="font-semibold underline">Sign in</Link>
      </p>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <label className="block text-sm font-medium">
        New password
        <input name="password" type="password" required minLength={10} autoComplete="new-password" className={input} />
        <span className="mt-1 block text-xs text-granite-500">At least 10 characters.</span>
      </label>
      <label className="block text-sm font-medium">
        Confirm new password
        <input name="confirm" type="password" required minLength={10} autoComplete="new-password" className={input} />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}{" "}
          {error.includes("expired") && (
            <Link href="/lost-password/" className="font-semibold underline">
              Request a new link
            </Link>
          )}
        </p>
      )}
      <button disabled={pending} className={button}>
        {pending ? "Please wait…" : "Save Password"}
      </button>
    </form>
  );
}
