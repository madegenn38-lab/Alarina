"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { enterDemo, logIn, signUp, useUser } from "@/lib/auth";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [emailSentTo, setEmailSentTo] = useState("");
  // Until the page's JavaScript runs, a browser would submit this form by putting the
  // password in the web address. The button stays off until we are ready to handle it.
  const ready = useUser() !== undefined;

  async function continueAsDemo() {
    await enterDemo();
    router.push("/app");
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    if (mode === "signup" && !name) return setError("Please enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Please enter a valid email address.");
    if (!password) return setError("Please enter a password.");

    setError("");
    setBusy(true);
    const { error, checkEmail } =
      mode === "signup"
        ? await signUp(name, email, password)
        : { error: await logIn(email, password), checkEmail: false };
    setBusy(false);
    if (error) return setError(error);
    if (checkEmail) return setEmailSentTo(email);
    router.push("/app");
  }

  if (emailSentTo) {
    return (
      <div className="success-box">
        <span className="success-icon">✓</span>
        <p className="auth-sub">
          We sent a link to {emailSentTo}. Open it to confirm your email, then{" "}
          <Link href="/login">log in</Link>.
        </p>
      </div>
    );
  }

  return (
    <>
      <p className="prototype-note">
        Your account is real, but this is still a prototype: deals are saved
        only in this browser, and no real money moves.
      </p>

      <button type="button" className="btn btn-dark btn-block" onClick={continueAsDemo}>
        Continue with the demo account
      </button>

      <div className="auth-divider">or</div>

      <form className="form" onSubmit={onSubmit} noValidate>
        {mode === "signup" && (
          <div className="field">
            <label htmlFor="name">Full name</label>
            <input id="name" name="name" autoComplete="name" placeholder="Ada Okafor" />
          </div>
        )}
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
          />
        </div>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn btn-light btn-block" disabled={busy || !ready}>
          {busy ? "One moment…" : mode === "signup" ? "Create account" : "Log in"}
        </button>
      </form>

      <p className="auth-alt">
        {mode === "signup" ? (
          <>
            Already have an account? <Link href="/login">Log in</Link>
          </>
        ) : (
          <>
            New to Alarina? <Link href="/signup">Create an account</Link>
          </>
        )}
      </p>
    </>
  );
}
