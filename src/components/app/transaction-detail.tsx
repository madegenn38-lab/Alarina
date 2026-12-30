"use client";

import Link from "next/link";
import { use, useState, type FormEvent, type ReactNode } from "react";
import { useUser } from "@/lib/auth";
import {
  addDisputeMessage,
  cancelTransaction,
  claimPayment,
  claimableFrom,
  confirmDelivery,
  counterOffer,
  formatDate,
  formatDateTime,
  formatNaira,
  fundTransaction,
  markDelivered,
  openDispute,
  otherRole,
  partyName,
  resolveDisputeAsReviewer,
  respondToOffer,
  useTransaction,
  type Role,
  type Transaction,
} from "@/lib/store";
import { initials } from "./app-shell";
import { StatusBadge, myRole, progressCount, progressSteps } from "./ui";

export function TransactionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const t = useTransaction(id);
  const user = useUser();

  if (!t) {
    return (
      <div className="empty">
        <p>We couldn&apos;t find that transaction.</p>
        <Link href="/app" className="btn btn-light">
          Back to transactions
        </Link>
      </div>
    );
  }

  // Keyed so the "viewing as" choice resets when moving between transactions.
  return <Detail key={t.id} t={t} defaultRole={myRole(t, user)} />;
}

function Detail({ t, defaultRole }: { t: Transaction; defaultRole: Role }) {
  const [viewAs, setViewAs] = useState<Role>(defaultRole);
  const done = progressCount(t);

  return (
    <div className="detail">
      <Link href="/app" className="back-link">
        ← Transactions
      </Link>

      <div className="detail-head">
        <div>
          <div className="detail-title">
            <h1>{t.title}</h1>
            <StatusBadge status={t.status} />
          </div>
          <p>
            {t.buyerName} is buying from {t.sellerName} · opened {formatDate(t.createdAt)}
          </p>
        </div>

        <div className="view-as">
          <span>Viewing as</span>
          <div className="segmented segmented-small" role="radiogroup" aria-label="Viewing as">
            {(["buyer", "seller"] as const).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={viewAs === r}
                className={viewAs === r ? "active" : undefined}
                onClick={() => setViewAs(r)}
              >
                {r === "buyer" ? "Buyer" : "Seller"} · {partyName(t, r)}
              </button>
            ))}
          </div>
          <small>Demo: switch sides to play the other party.</small>
        </div>
      </div>

      {t.status !== "cancelled" && (
        <ol className="progress">
          {progressSteps.map((s, i) => (
            <li
              key={s.key}
              className={i < done ? "complete" : i === done && t.status !== "completed" ? "current" : undefined}
            >
              <span className="progress-dot">{i < done ? "✓" : i + 1}</span>
              <span>{s.label}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="detail-grid">
        <div className="detail-main">
          <ActionPanel t={t} as={viewAs} />
          {t.dispute && <DisputePanel t={t} as={viewAs} />}
          <OfferHistory t={t} />
        </div>

        <aside className="detail-side">
          <div className="panel">
            <h2>Summary</h2>
            <dl className="facts">
              <div>
                <dt>Buyer</dt>
                <dd>{t.buyerName}</dd>
              </div>
              <div>
                <dt>Seller</dt>
                <dd>{t.sellerName}</dd>
              </div>
              <div>
                <dt>{t.status === "negotiating" ? "Latest offer" : "Agreed amount"}</dt>
                <dd>{formatNaira(t.amount)}</dd>
              </div>
              <div>
                <dt>Alarina fee</dt>
                <dd>{formatNaira(t.fee)}</dd>
              </div>
              <div>
                <dt>Delivery time</dt>
                <dd>{t.days} days</dd>
              </div>
            </dl>
            {t.description && <p className="detail-description">{t.description}</p>}
          </div>

          <div className="panel">
            <h2>Activity</h2>
            <ol className="timeline">
              {[...t.events].reverse().map((e) => (
                <li key={e.id}>
                  <span className={`who who-${e.by}`}>{e.by === "alarina" ? "A" : initials(partyName(t, e.by))}</span>
                  <div>
                    <p>
                      <strong>{partyName(t, e.by)}</strong> {e.text}
                    </p>
                    <time>{formatDateTime(e.at)}</time>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}

/* ---------- the "what do I do now" panel ---------- */

function ActionPanel({ t, as }: { t: Transaction; as: Role }) {
  const other = partyName(t, otherRole(as));
  const total = t.amount + t.fee;

  switch (t.status) {
    case "negotiating": {
      const last = t.offers[t.offers.length - 1]!;
      if (last.by === as) {
        return (
          <Panel tone="waiting" title={`Waiting for ${other} to respond`}>
            <p>
              You offered <strong>{formatNaira(last.amount)}</strong> for delivery in{" "}
              <strong>{last.days} days</strong>. They can accept it, decline it or send a counter-offer.
            </p>
            <div className="panel-actions">
              <button type="button" className="btn btn-danger" onClick={() => cancelTransaction(t.id, as)}>
                Withdraw and cancel
              </button>
            </div>
          </Panel>
        );
      }
      return <RespondToOffer t={t} as={as} />;
    }

    case "awaiting_payment":
      return as === "buyer" ? (
        <Panel tone="action" title="Terms agreed. Pay into Alarina to start.">
          <p>
            Alarina holds the payment. {t.sellerName} sees that it&apos;s there, but only receives it
            when you confirm the delivery.
          </p>
          <div className="summary">
            <div>
              <span>Agreed amount</span>
              <span>{formatNaira(t.amount)}</span>
            </div>
            <div>
              <span>Alarina fee</span>
              <span>{formatNaira(t.fee)}</span>
            </div>
            <div className="summary-total">
              <span>You pay</span>
              <span>{formatNaira(total)}</span>
            </div>
          </div>
          <div className="panel-actions">
            <button type="button" className="btn btn-dark" onClick={() => fundTransaction(t.id, as)}>
              Pay {formatNaira(total)} (simulated)
            </button>
            <button type="button" className="btn btn-light" onClick={() => cancelTransaction(t.id, as)}>
              Cancel transaction
            </button>
          </div>
        </Panel>
      ) : (
        <Panel tone="waiting" title={`Waiting for ${t.buyerName} to pay`}>
          <p>
            Terms are agreed at <strong>{formatNaira(t.amount)}</strong>. Don&apos;t start work until
            Alarina confirms the payment is held.
          </p>
        </Panel>
      );

    case "in_progress":
      return as === "seller" ? <MarkDelivered t={t} /> : (
        <Panel tone="waiting" title={`${t.sellerName} is working on it`}>
          <p>
            Alarina is holding <strong>{formatNaira(t.amount)}</strong>. Delivery is due within{" "}
            {t.days} days of payment. You&apos;ll be asked to confirm once it&apos;s marked as delivered.
          </p>
          <ReportProblem t={t} as={as} />
        </Panel>
      );

    case "delivered":
      return as === "buyer" ? (
        <Panel tone="action" title={`${t.sellerName} marked this as delivered`}>
          {t.deliveryNote && <blockquote className="quote">{t.deliveryNote}</blockquote>}
          <p>
            Check that everything matches what you agreed. Confirming releases{" "}
            <strong>{formatNaira(t.amount)}</strong> to {t.sellerName}. This can&apos;t be undone.
          </p>
          <div className="panel-actions">
            <button type="button" className="btn btn-green" onClick={() => confirmDelivery(t.id, as)}>
              Confirm and release payment
            </button>
          </div>
          <ReportProblem t={t} as={as} />
        </Panel>
      ) : (
        <WaitingForBuyer t={t} />
      );

    case "disputed":
      return (
        <Panel tone="danger" title="This transaction is in dispute">
          <p>
            The payment is on hold. Add any evidence to the case below. Alarina will decide using the
            agreed terms.
          </p>
        </Panel>
      );

    case "completed":
      return (
        <Panel tone="success" title="Transaction complete">
          <p>
            {t.dispute?.outcome === "released"
              ? `The dispute was decided in the seller's favour and ${formatNaira(t.amount)} was released to ${t.sellerName}.`
              : `${formatNaira(t.amount)} was released to ${t.sellerName}.`}
          </p>
        </Panel>
      );

    case "cancelled":
      return (
        <Panel tone="muted" title="Transaction closed">
          <p>
            {t.dispute?.outcome === "refunded"
              ? `The dispute was decided in the buyer's favour and ${t.buyerName} was refunded ${formatNaira(t.amount + t.fee)}, including the fee.`
              : "This transaction was cancelled before any payment was made."}
          </p>
        </Panel>
      );
  }
}

function Panel({
  tone,
  title,
  children,
}: {
  tone: "action" | "waiting" | "success" | "danger" | "muted";
  title: string;
  children: ReactNode;
}) {
  return (
    <section className={`panel action-panel tone-${tone}`}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function RespondToOffer({ t, as }: { t: Transaction; as: Role }) {
  const last = t.offers[t.offers.length - 1]!;
  const [countering, setCountering] = useState(false);
  const [error, setError] = useState("");

  function onCounter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const result = counterOffer(t.id, as, {
      amount: Number(String(data.get("amount")).replace(/[^\d]/g, "")),
      days: Number(data.get("days")),
      note: String(data.get("note") ?? "").trim(),
    });
    if (!result.ok) return setError(result.error);
    setCountering(false);
  }

  return (
    <Panel tone="action" title={`${partyName(t, last.by)} sent you an offer`}>
      <div className="offer-big">
        <div>
          <span>Amount</span>
          <strong>{formatNaira(last.amount)}</strong>
        </div>
        <div>
          <span>Delivery</span>
          <strong>{last.days} days</strong>
        </div>
      </div>
      {last.note && <blockquote className="quote">{last.note}</blockquote>}

      {countering ? (
        <form className="form counter-form" onSubmit={onCounter} noValidate>
          <div className="form-row">
            <div className="field">
              <label htmlFor="c-amount">Your amount (₦)</label>
              <input id="c-amount" name="amount" inputMode="numeric" defaultValue={last.amount} />
            </div>
            <div className="field">
              <label htmlFor="c-days">Delivery (days)</label>
              <input id="c-days" name="days" type="number" min={1} defaultValue={last.days} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="c-note">Note</label>
            <input id="c-note" name="note" placeholder="Explain your counter-offer" />
          </div>
          {error && <p className="form-error">{error}</p>}
          <div className="panel-actions">
            <button type="submit" className="btn btn-dark">
              Send counter-offer
            </button>
            <button type="button" className="btn btn-light" onClick={() => setCountering(false)}>
              Back
            </button>
          </div>
        </form>
      ) : (
        <div className="panel-actions">
          <button type="button" className="btn btn-green" onClick={() => respondToOffer(t.id, as, "accept")}>
            Accept offer
          </button>
          <button type="button" className="btn btn-light" onClick={() => setCountering(true)}>
            Counter
          </button>
          <button type="button" className="btn btn-danger" onClick={() => respondToOffer(t.id, as, "decline")}>
            Decline
          </button>
        </div>
      )}
    </Panel>
  );
}

function MarkDelivered({ t }: { t: Transaction }) {
  return (
    <Panel tone="action" title="Payment is held. You can start work.">
      <p>
        Alarina is holding <strong>{formatNaira(t.amount)}</strong> for you. When you&apos;ve
        delivered, mark it here and add a note or link as proof.
      </p>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          markDelivered(t.id, "seller", String(new FormData(e.currentTarget).get("note") ?? "").trim());
        }}
      >
        <div className="field">
          <label htmlFor="d-note">Delivery note</label>
          <textarea id="d-note" name="note" placeholder="e.g. Final files shared at drive.example.com/…, courier tracking number…" />
        </div>
        <div className="panel-actions">
          <button type="submit" className="btn btn-dark">
            Mark as delivered
          </button>
        </div>
      </form>
      <ReportProblem t={t} as="seller" />
    </Panel>
  );
}

function WaitingForBuyer({ t }: { t: Transaction }) {
  const [now] = useState(Date.now);
  const from = claimableFrom(t);
  const canClaim = from !== null && now >= from.getTime();

  return (
    <Panel tone={canClaim ? "action" : "waiting"} title={`Waiting for ${t.buyerName} to confirm`}>
      <p>
        You marked this as delivered. The payment is released as soon as the buyer confirms.{" "}
        {canClaim
          ? "They haven't answered in time, so you can claim it now."
          : from && `If they don't answer, you can claim it yourself from ${formatDateTime(from.toISOString())}.`}
      </p>
      {canClaim && (
        <div className="panel-actions">
          <button type="button" className="btn btn-green" onClick={() => claimPayment(t.id, "seller")}>
            Claim {formatNaira(t.amount)}
          </button>
        </div>
      )}
      <ReportProblem t={t} as="seller" />
    </Panel>
  );
}

const disputeReasons = [
  "Not delivered",
  "Not as described",
  "Partly delivered",
  "Buyer is not responding",
  "Something else",
];

function ReportProblem({ t, as }: { t: Transaction; as: Role }) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" className="link-button" onClick={() => setOpen(true)}>
        Report a problem
      </button>
    );
  }

  return (
    <form
      className="form problem-form"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        openDispute(t.id, as, String(data.get("reason")), String(data.get("details") ?? "").trim());
      }}
    >
      <h3>Open a dispute</h3>
      <p>The payment stays on hold while Alarina reviews the case. Try talking to the other side first.</p>
      <div className="field">
        <label htmlFor="p-reason">What went wrong?</label>
        <select id="p-reason" name="reason">
          {disputeReasons.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="p-details">Details</label>
        <textarea id="p-details" name="details" placeholder="What did you agree, and what happened?" />
      </div>
      <div className="panel-actions">
        <button type="submit" className="btn btn-danger">
          Open dispute
        </button>
        <button type="button" className="btn btn-light" onClick={() => setOpen(false)}>
          Never mind
        </button>
      </div>
    </form>
  );
}

function DisputePanel({ t, as }: { t: Transaction; as: Role }) {
  const d = t.dispute!;
  const open = t.status === "disputed";
  const [text, setText] = useState("");

  return (
    <section className="panel">
      <h2>Dispute case</h2>
      <p className="muted">
        Opened by {partyName(t, d.openedBy)} on {formatDate(d.at)} · Reason: {d.reason}
      </p>

      <ol className="thread">
        {d.messages.map((m) => (
          <li key={m.id} className={m.by === "alarina" ? "from-alarina" : m.by === as ? "from-me" : undefined}>
            <strong>{partyName(t, m.by)}</strong>
            <p>{m.text}</p>
            <time>{formatDateTime(m.at)}</time>
          </li>
        ))}
      </ol>

      {open && (
        <>
          <form
            className="thread-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              addDisputeMessage(t.id, as, text.trim());
              setText("");
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Add evidence or a message…"
              aria-label="Message"
            />
            <button type="submit" className="btn btn-dark">
              Send
            </button>
          </form>

          <div className="reviewer-demo">
            <span>Demo: act as the Alarina reviewer</span>
            <div className="panel-actions">
              <button type="button" className="btn btn-light" onClick={() => resolveDisputeAsReviewer(t.id, "released")}>
                Release to seller
              </button>
              <button type="button" className="btn btn-light" onClick={() => resolveDisputeAsReviewer(t.id, "refunded")}>
                Refund buyer
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function OfferHistory({ t }: { t: Transaction }) {
  const labels = {
    pending: "Pending",
    accepted: "Accepted",
    declined: "Declined",
    countered: "Countered",
    withdrawn: "Withdrawn",
  } as const;

  return (
    <section className="panel">
      <h2>Offers</h2>
      <ul className="offers">
        {[...t.offers].reverse().map((o) => (
          <li key={o.id}>
            <div>
              <strong>{formatNaira(o.amount)}</strong> · {o.days} days
              <small>
                {partyName(t, o.by)} ({o.by}) · {formatDateTime(o.at)}
              </small>
              {o.note && <p>{o.note}</p>}
            </div>
            <span className={`offer-status offer-${o.status}`}>{labels[o.status]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
