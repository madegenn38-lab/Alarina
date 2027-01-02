"use client";

import Link from "next/link";
import { useState } from "react";
import { useDeals, type Deal } from "@/lib/deals";
import { formatDate, formatNaira } from "@/lib/store";
import { StatusBadge, nextStepText, waitingOn } from "./ui";

type Filter = "all" | "action" | "active" | "closed";

const filters: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "action", label: "Needs your action" },
  { key: "active", label: "Active" },
  { key: "closed", label: "Closed" },
];

function nextStep(t: Deal, myMove: boolean) {
  if (t.inviteCode) return "Send the invite link";
  if (t.status === "negotiating" && !myMove) return "Waiting for an answer";
  return nextStepText[t.status][t.role === "seller" ? "seller" : "buyer"];
}

export function Dashboard() {
  const { deals, error } = useDeals();
  if (!deals) return <div className="app-loading" role="status">{error ?? "Loading…"}</div>;
  return <DealList transactions={deals} />;
}

function DealList({ transactions }: { transactions: Deal[] }) {
  const [filter, setFilter] = useState<Filter>("all");

  const rows = transactions.map((t) => ({
    t,
    myMove: waitingOn(t) === t.role || t.inviteCode !== undefined,
  }));

  const isClosed = (s: string) => s === "completed" || s === "cancelled";
  const held = transactions
    .filter((t) => ["in_progress", "delivered", "disputed"].includes(t.status))
    .reduce((sum, t) => sum + t.amount, 0);
  const actionCount = rows.filter((r) => r.myMove).length;
  const completed = transactions.filter((t) => t.status === "completed");

  const visible = rows.filter(({ t, myMove }) => {
    if (filter === "action") return myMove;
    if (filter === "active") return !isClosed(t.status);
    if (filter === "closed") return isClosed(t.status);
    return true;
  });

  return (
    <div className="dashboard">
      <div className="page-head">
        <div>
          <h1>Transactions</h1>
          <p>Every deal you&apos;re part of, as a buyer or a seller.</p>
        </div>
        <Link href="/app/new" className="btn btn-dark">
          + New transaction
        </Link>
      </div>

      <div className="stats">
        <div className="stat">
          <span>Held by Alarina</span>
          <strong>{formatNaira(held)}</strong>
          <small>Across active transactions</small>
        </div>
        <div className="stat">
          <span>Needs your action</span>
          <strong>{actionCount}</strong>
          <small>{actionCount === 1 ? "Transaction" : "Transactions"} waiting on you</small>
        </div>
        <div className="stat">
          <span>Completed</span>
          <strong>{completed.length}</strong>
          <small>{formatNaira(completed.reduce((s, t) => s + t.amount, 0))} in total</small>
        </div>
      </div>

      <div className="tabs" role="tablist">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            className={filter === f.key ? "tab active" : "tab"}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
            {f.key === "action" && actionCount > 0 && <span className="tab-count">{actionCount}</span>}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <div className="empty">
          <p>No transactions here yet.</p>
          <Link href="/app/new" className="btn btn-light">
            Start a transaction
          </Link>
        </div>
      ) : (
        <ul className="tx-list">
          {visible.map(({ t, myMove }) => (
            <li key={t.id}>
              <Link href={`/app/transactions/${t.id}`} className="tx-row">
                <div className="tx-main">
                  <strong>{t.title}</strong>
                  <span>
                    {t.role === "buyer" ? `Buying from ${t.sellerName}` : `Selling to ${t.buyerName}`} ·{" "}
                    {formatDate(t.createdAt)}
                  </span>
                </div>
                <div className={myMove ? "tx-next tx-next-mine" : "tx-next"}>
                  {myMove && <span className="dot" />}
                  {nextStep(t, myMove)}
                </div>
                <StatusBadge status={t.status} />
                <div className="tx-amount">{formatNaira(t.amount)}</div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
