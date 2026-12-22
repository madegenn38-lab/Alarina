import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";
import { SiteNav } from "@/components/site-chrome";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <div className="auth-page">
      <SiteNav />
      <main className="auth-main">
        <div className="auth-card">
          <h1>Welcome back</h1>
          <p className="auth-sub">Log in to see your transactions.</p>
          <AuthForm mode="login" />
        </div>
      </main>
    </div>
  );
}
