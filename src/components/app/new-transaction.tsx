"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useUser } from "@/lib/auth";
import { startDeal } from "@/lib/deals";
import {
  alarinaFee,
  formatNaira,
  type Role,
} from "@/lib/store";

export function NewTransactionForm() {
  const router = useRouter();
  const user = useUser();
  const [role, setRole] = useState<Role>("buyer");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const amountValue = Number(amount.replace(/[^\d]/g, "")) || 0;
  const fee = alarinaFee(amountValue);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!user) return;
    const data = new FormData(e.currentTarget);
    setError("");
    setBusy(true);
    const result = await startDeal(user, {
      title: String(data.get("title") ?? ""),
      description: String(data.get("description") ?? "").trim(),
      role,
      counterpartyName: String(data.get("counterparty") ?? ""),
      amount: amountValue,
      days: Number(data.get("days")),
      note: String(data.get("note") ?? "").trim(),
    });
    if (result.error === undefined) return router.push(`/app/transactions/${result.id}`);
    setBusy(false);
    setError(result.error);
  }

  return (
    <div className="narrow">
      <Link href="/app" className="back-link">
        ← Transactions
      </Link>
      <div className="page-head">
        <div>
          <h1>New transaction</h1>
          <p>Describe the deal and make the first offer. The other side can accept or counter it.</p>
        </div>
      </div>

      <form className="form panel" onSubmit={onSubmit} noValidate>
        <div className="field">
          <span className="field-label">I am the</span>
          <div className="segmented" role="radiogroup" aria-label="Your role">
            {(["buyer", "seller"] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={role === r}
                className={role === r ? "active" : undefined}
                onClick={() => setRole(r)}
              >
                {r === "buyer" ? "Buyer — I'm paying" : "Seller — I'm being paid"}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label htmlFor="title">What is the deal for?</label>
          <input id="title" name="title" placeholder="e.g. Website redesign, used iPhone 15" />
        </div>

        <div className="field">
          <label htmlFor="description">Details</label>
          <textarea
            id="description"
            name="description"
            placeholder="What exactly will be delivered? Include anything that would help settle a disagreement later."
          />
        </div>

        <div className="field">
          <label htmlFor="counterparty">{role === "buyer" ? "Seller's name" : "Buyer's name"}</label>
          <input id="counterparty" name="counterparty" placeholder="Full name or business name" />
          <span className="field-hint">
            {user?.isDemo ? "In the demo you play both sides." : "Next, you'll get a link to send them."}
          </span>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="amount">Amount (₦)</label>
            <input
              id="amount"
              name="amount"
              inputMode="numeric"
              placeholder="250,000"
              value={amount}
              onChange={(e) => {
                const digits = e.target.value.replace(/[^\d]/g, "");
                setAmount(digits ? Number(digits).toLocaleString("en-NG") : "");
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="days">Delivery time (days)</label>
            <input id="days" name="days" type="number" min={1} defaultValue={7} />
          </div>
        </div>

        <div className="field">
          <label htmlFor="note">Note with your offer (optional)</label>
          <input id="note" name="note" placeholder="e.g. Includes two rounds of revisions" />
        </div>

        {amountValue > 0 && (
          <div className="summary">
            <div>
              <span>Agreed amount</span>
              <span>{formatNaira(amountValue)}</span>
            </div>
            <div>
              <span>Alarina fee (paid by the buyer)</span>
              <span>{formatNaira(fee)}</span>
            </div>
            <div className="summary-total">
              <span>Buyer pays</span>
              <span>{formatNaira(amountValue + fee)}</span>
            </div>
          </div>
        )}

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="form-actions">
          <Link href="/app" className="btn btn-light">
            Cancel
          </Link>
          <button type="submit" className="btn btn-dark" disabled={busy}>
            {busy ? "One moment…" : "Create offer"}
          </button>
        </div>
      </form>
    </div>
  );
}
