"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { DEMO_USER } from "@/components/auth-form";
import { resetDemoData, signIn, signOut, useHydrated, useUser } from "@/lib/store";

const links = [
  { href: "/app", label: "Transactions" },
  { href: "/app/new", label: "New transaction" },
];

export function AppShell({ children }: { children: ReactNode }) {
  const user = useUser();
  const hydrated = useHydrated();
  const router = useRouter();

  return (
    <div className="app">
      <div className="app-banner">
        Prototype with demo data. No real money moves, and everything is saved
        only in this browser.
        <button
          type="button"
          onClick={() => {
            if (confirm("Reset all transactions to the original demo data?")) {
              resetDemoData();
              router.push("/app");
            }
          }}
        >
          Reset demo data
        </button>
      </div>

      <header className="app-header">
        <div className="app-header-left">
          <Link href="/" className="app-logo">
            <span className="brand-mark">A</span>
            <span>Alarina</span>
          </Link>
          {user && (
            <Suspense fallback={<AppNav pathname={null} />}>
              <CurrentAppNav />
            </Suspense>
          )}
        </div>

        {user && (
          <div className="app-user">
            <span className="avatar">{initials(user.name)}</span>
            <span className="app-user-name">{user.name}</span>
            <button
              type="button"
              className="btn btn-light app-signout"
              onClick={() => {
                signOut();
                router.push("/");
              }}
            >
              Log out
            </button>
          </div>
        )}
      </header>

      <main className="app-main">
        {/* Pages always render so Next.js can prerender and validate them;
            they stay hidden until the browser data and session are ready. */}
        <div hidden={!hydrated || !user}>{children}</div>
        {!hydrated ? (
          <div className="app-loading">Loading…</div>
        ) : !user ? (
          <div className="app-gate">
            <h1>Log in to continue</h1>
            <p>Use the demo account to explore Alarina with sample transactions.</p>
            <button
              type="button"
              className="btn btn-dark"
              onClick={() => signIn(DEMO_USER)}
            >
              Continue with the demo account
            </button>
            <p className="app-gate-alt">
              or <Link href="/login">log in</Link> · <Link href="/signup">sign up</Link>
            </p>
          </div>
        ) : null}
      </main>
    </div>
  );
}

// usePathname is request data, so it lives in its own Suspense boundary.
function CurrentAppNav() {
  return <AppNav pathname={usePathname()} />;
}

function AppNav({ pathname }: { pathname: string | null }) {
  return (
    <nav className="app-nav">
      {links.map((l) => (
        <Link key={l.href} href={l.href} className={pathname === l.href ? "active" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}
