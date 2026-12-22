"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

export function DemoForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState("");

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    if (!name) return setError("Please enter your name.");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Please enter a valid work email.");
    // Prototype: the request is not sent anywhere yet. Connect this to your CRM or email.
    setSentTo(email);
  }

  if (sentTo) {
    return (
      <div className="success-box">
        <span className="success-icon">✓</span>
        <h1>Thanks, we&apos;ll be in touch</h1>
        <p className="auth-sub">
          Our team will reply to {sentTo} within one business day. In the
          meantime, you can explore the product with demo data.
        </p>
        <Link href="/app" className="btn btn-dark">
          Try the prototype
        </Link>
      </div>
    );
  }

  return (
    <>
      <h1>Get a demo</h1>
      <p className="auth-sub">
        Tell us a little about your business and we&apos;ll show you how
        Alarina fits into your deals.
      </p>
      <p className="prototype-note">
        Prototype: this form doesn&apos;t send anything yet.
      </p>

      <form className="form" onSubmit={onSubmit} noValidate>
        <div className="form-row">
          <div className="field">
            <label htmlFor="name">Full name</label>
            <input id="name" name="name" autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="email">Work email</label>
            <input id="email" name="email" type="email" autoComplete="email" />
          </div>
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="company">Company</label>
            <input id="company" name="company" autoComplete="organization" />
          </div>
          <div className="field">
            <label htmlFor="volume">Monthly transactions</label>
            <select id="volume" name="volume" defaultValue="1-20">
              <option value="1-20">1–20</option>
              <option value="21-200">21–200</option>
              <option value="201-2000">201–2,000</option>
              <option value="2000+">More than 2,000</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="message">What do you want to use Alarina for?</label>
          <textarea id="message" name="message" />
        </div>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn btn-dark">
          Request a demo
        </button>
      </form>
    </>
  );
}
