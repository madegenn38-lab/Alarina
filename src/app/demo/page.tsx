import type { Metadata } from "next";
import { DemoForm } from "@/components/demo-form";
import { SiteFooter, SiteNav } from "@/components/site-chrome";

export const metadata: Metadata = { title: "Get a demo" };

export default function DemoPage() {
  return (
    <div className="auth-page">
      <SiteNav />
      <main className="auth-main">
        <div className="auth-card auth-card-wide">
          <DemoForm />
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
