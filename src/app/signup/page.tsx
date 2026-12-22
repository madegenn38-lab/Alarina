import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { SiteNav } from "@/components/site-chrome";

export const metadata: Metadata = { title: "Sign up" };

export default function SignupPage() {
  return (
    <div className="auth-page">
      <SiteNav />
      <main className="auth-main">
        <div className="auth-card">
          <h1>Create your account</h1>
          <p className="auth-sub">
            Start your first transaction in minutes. You pay nothing until terms
            are agreed.
          </p>
          <AuthForm mode="signup" />
        </div>
      </main>
    </div>
  );
}
