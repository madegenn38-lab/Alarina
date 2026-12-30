"use client";

import Link from "next/link";
import { use, useState, type FormEvent, type ReactNode } from "react";
import { useUser } from "@/lib/auth";
import type { Move } from "@/lib/deal-rules";
import { useDeal, type Deal } from "@/lib/deals";
import {
  claimableFrom,
  formatDate,
  formatDateTime,
  formatNaira,
  otherRole,
  partyName,
  type Role,
  type Transaction,
} from "@/lib/store";
import { initials } from "./app-shell";
import { StatusBadge, progressCount, progressSteps } from "./ui";

/** Makes a move on the open deal. True when it worked. */
type Act = (move: Move) => Promise<boolean>;

export function TransactionDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { deal, error, send } = useDeal(id);

  if (!deal && !error) return <div className="app-loading" role="status">Loading…</div>;
  if (!deal) {
    return (
      <div className="empty">
        <p>{error}</p>
        <Link href="/app" className="btn btn-light">
          Back to transactions
        </Link>
      </div>
    );
  }

  // Keyed so the "viewing as" choice resets when moving between transactions.
  return <Detail key={deal.id} t={deal} send={send} />;
}

function Detail({ t, send }: { t: Deal; send: ReturnType<typeof useDeal>["send"] }) {
  const isDemo = useUser()?.isDemo;
  const [viewAs, setViewAs] = useState(t.role);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const done = progressCount(t);
  // A reviewer only opens deals in dispute, where both sides see the same panel.
  const side = viewAs === "admin" ? "buyer" : viewAs;

  const act: Act = async (move) => {
    setError("");
    setBusy(true);
    const problem = await send(move, move.type === "resolve" ? "admin" : viewAs);
    setBusy(false);
    setError(problem ?? "");
    return problem === null;
  };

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

        {isDemo && (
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
        )}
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
          {error && <p className="form-error" role="alert">{error}</p>}
          {/* Turns off every button inside while a move is being saved. */}
          <fieldset className="moves" disabled={busy}>
            <ActionPanel t={t} as={side} act={act} />
            {t.dispute && (
              <DisputePanel t={t} as={viewAs} act={act} canDecide={isDemo || viewAs === "admin"} />
            )}
          </fieldset>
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

function ActionPanel({ t, as, act }: { t: Deal; as: Role; act: Act }) {
  const other = partyName(t, otherRole(as));
  const total = t.amount + t.fee;

  switch (t.status) {
    case "negotiating": {
      const last = t.offers[t.offers.length - 1]!;
      if (t.inviteCode) return <Invite code={t.inviteCode} other={other} act={act} />;
      if (last.by === as) {
        return (
          <Panel tone="waiting" title={`Waiting for ${other} to respond`}>
            <p>
              You offered <strong>{formatNaira(last.amount)}</strong> for delivery in{" "}
              <strong>{last.days} days</strong>. They can accept it, decline it or send a counter-offer.
            </p>
            <div className="panel-actions">
              <button type="button" className="btn btn-danger" onClick={() => act({ type: "cancel" })}>
                Withdraw and cancel
              </button>
            </div>
          </Panel>
        );
      }
      return <RespondToOffer t={t} act={act} />;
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
            <button type="button" className="btn btn-dark" onClick={() => act({ type: "pay" })}>
              Pay {formatNaira(total)} (simulated)
            </button>
            <button type="button" className="btn btn-light" onClick={() => act({ type: "cancel" })}>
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
          <div className="panel-actions">
            <button type="button" className="btn btn-light" onClick={() => act({ type: "cancel" })}>
              Cancel transaction
            </button>
          </div>
        </Panel>
      );

    case "in_progress":
      return as === "seller" ? <MarkDelivered t={t} act={act} /> : (
        <Panel tone="waiting" title={`${t.sellerName} is working on it`}>
          <p>
            Alarina is holding <strong>{formatNaira(t.amount)}</strong>. Delivery is due within{" "}
            {t.days} days of payment. You&apos;ll be asked to confirm once it&apos;s marked as delivered.
          </p>
          <ReportProblem act={act} />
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
            <button type="button" className="btn btn-green" onClick={() => act({ type: "confirm" })}>
              Confirm and release payment
            </button>
          </div>
          <ReportProblem act={act} />
        </Panel>
      ) : (
        <WaitingForBuyer t={t} act={act} />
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

function Invite({ code, other, act }: { code: string; other: string; act: Act }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/app/join/${code}`;

  return (
    <Panel tone="action" title={`Send this link to ${other}`}>
      <p>
        They need it to see your offer. The first person to use it joins the deal, so send it only to them.
      </p>
      <div className="invite">
        <input readOnly value={link} aria-label="Invite link" onFocus={(e) => e.target.select()} />
        <button
          type="button"
          className="btn btn-dark"
          onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
      </div>
      <div className="panel-actions">
        <button type="button" className="btn btn-danger" onClick={() => act({ type: "cancel" })}>
          Withdraw and cancel
        </button>
      </div>
    </Panel>
  );
}

function RespondToOffer({ t, act }: { t: Transaction; act: Act }) {
  const last = t.offers[t.offers.length - 1]!;
  const [countering, setCountering] = useState(false);

  async function onCounter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const sent = await act({
      type: "counter",
      amount: Number(String(data.get("amount")).replace(/[^\d]/g, "")),
      days: Number(data.get("days")),
      note: String(data.get("note") ?? "").trim(),
    });
    if (sent) setCountering(false);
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
          <button type="button" className="btn btn-green" onClick={() => act({ type: "accept" })}>
            Accept offer
          </button>
          <button type="button" className="btn btn-light" onClick={() => setCountering(true)}>
            Counter
          </button>
          <button type="button" className="btn btn-danger" onClick={() => act({ type: "decline" })}>
            Decline
          </button>
        </div>
      )}
    </Panel>
  );
}

function MarkDelivered({ t, act }: { t: Transaction; act: Act }) {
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
          const note = String(new FormData(e.currentTarget).get("note") ?? "").trim();
          void act({ type: "deliver", note });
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
      <ReportProblem act={act} />
    </Panel>
  );
}

function WaitingForBuyer({ t, act }: { t: Transaction; act: Act }) {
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
          <button type="button" className="btn btn-green" onClick={() => act({ type: "claim" })}>
            Claim {formatNaira(t.amount)}
          </button>
        </div>
      )}
      <ReportProblem act={act} />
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

function ReportProblem({ act }: { act: Act }) {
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
        void act({
          type: "dispute",
          reason: String(data.get("reason")),
          details: String(data.get("details") ?? "").trim(),
        });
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

function DisputePanel({
  t,
  as,
  act,
  canDecide,
}: {
  t: Transaction;
  as: Role | "admin";
  act: Act;
  canDecide?: boolean;
}) {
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

      {open && as !== "admin" && (
        <form
          className="thread-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (text.trim() && (await act({ type: "message", text: text.trim() }))) setText("");
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add a message, or a link to your evidence…"
            aria-label="Message"
          />
          <button type="submit" className="btn btn-dark">
            Send
          </button>
        </form>
      )}

      {open && canDecide && (
        <div className="reviewer-demo">
          <span>
            {as === "admin"
              ? "You are the reviewer. A decision can't be undone."
              : "Demo: act as the Alarina reviewer"}
          </span>
          <div className="panel-actions">
            <button type="button" className="btn btn-light" onClick={() => act({ type: "resolve", outcome: "released" })}>
              Release to seller
            </button>
            <button type="button" className="btn btn-light" onClick={() => act({ type: "resolve", outcome: "refunded" })}>
              Refund buyer
            </button>
          </div>
        </div>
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
