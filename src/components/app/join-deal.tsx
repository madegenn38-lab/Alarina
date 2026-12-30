"use client";

import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { logOut, rememberInvite, useUser } from "@/lib/auth";
import { joinDeal } from "@/lib/deals";

export function JoinDeal({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const user = useUser();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Logging in or signing up leaves this page, so keep the invite until they come back.
  useEffect(() => {
    if (user === null) rememberInvite(code);
  }, [user, code]);

  async function join() {
    setBusy(true);
    const result = await joinDeal(code);
    if (result.error === undefined) return router.replace(`/app/transactions/${result.id}`);
    setBusy(false);
    setError(result.error);
  }

  return (
    <div className="app-gate">
      <h1>You&apos;ve been invited to a deal</h1>
      {user?.isDemo ? (
        <>
          <p>The demo account can&apos;t join real deals. Log in with your own account instead.</p>
          <button type="button" className="btn btn-dark" onClick={logOut}>
            Leave the demo
          </button>
        </>
      ) : (
        <>
          <p>Join to see the terms. You don&apos;t agree to anything until you accept the offer.</p>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="button" className="btn btn-dark" disabled={busy} onClick={join}>
            {busy ? "One moment…" : "Join the deal"}
          </button>
        </>
      )}
    </div>
  );
}
