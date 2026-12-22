"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signIn } from "@/lib/store";

export const DEMO_USER = { name: "Alex Morgan", email: "alex@example.com" };

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const [error, setError] = useState("");

  function continueAsDemo() {
    signIn(DEMO_USER);
    router.push("/app");
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const name = String(data.get("name") ?? "").trim();
    if (mode === "signup" && !name) return setError("Please enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Please enter a valid email address.");
    // Prototype: nothing is checked or sent anywhere. The password is never stored.
    signIn({ name: name || email.split("@")[0], email });
    router.push("/app");
  }

  return (
    <>
      <p className="prototype-note">
        Prototype: accounts aren&apos;t real yet. Your name and email stay in
        this browser, and the password isn&apos;t saved or sent anywhere.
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
        <button type="submit" className="btn btn-light btn-block">
          {mode === "signup" ? "Create account" : "Log in"}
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
