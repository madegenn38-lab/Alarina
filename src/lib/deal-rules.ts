/*
 * The rules of a deal: who can do what, and when.
 *
 * Each rule takes a deal and gives back a new one, or the reason the move is
 * refused. Nothing here touches the browser, the network, the clock or random
 * numbers, so the server can use the same file and tests can cover every case.
 */

export type Role = "buyer" | "seller";

export type TransactionStatus =
  | "negotiating"
  | "awaiting_payment"
  | "in_progress"
  | "delivered"
  | "disputed"
  | "completed"
  | "cancelled";

export type Offer = {
  id: string;
  by: Role;
  amount: number;
  days: number;
  note: string;
  status: "pending" | "accepted" | "declined" | "countered" | "withdrawn";
  at: string;
};

export type ActivityEvent = {
  id: string;
  at: string;
  by: Role | "alarina";
  text: string;
};

export type Dispute = {
  reason: string;
  openedBy: Role;
  at: string;
  messages: ActivityEvent[];
  outcome?: "released" | "refunded";
};

export type Transaction = {
  id: string;
  title: string;
  description: string;
  buyerName: string;
  sellerName: string;
  createdBy: Role;
  amount: number;
  /** Kept with the deal, so changing our prices later never changes a deal people agreed to. */
  fee: number;
  days: number;
  status: TransactionStatus;
  offers: Offer[];
  events: ActivityEvent[];
  deliveryNote?: string;
  deliveredAt?: string;
  dispute?: Dispute;
  createdAt: string;
};

export type NewDeal = {
  title: string;
  description: string;
  role: Role;
  myName: string;
  counterpartyName: string;
  amount: number;
  days: number;
  note: string;
};

/** Everything a person can do to a deal after it is created. */
export type Move =
  | { type: "accept" | "decline" | "cancel" | "pay" | "confirm" | "claim" }
  | { type: "counter"; amount: number; days: number; note: string }
  | { type: "deliver"; note: string }
  | { type: "dispute"; reason: string; details: string }
  | { type: "message"; text: string }
  | { type: "resolve"; outcome: "released" | "refunded" };

export type RuleResult =
  | { ok: true; deal: Transaction }
  | { ok: false; error: string };

/** The time and the ids come from the caller, so the same input always gives the same result. */
export type Context = { at: string; newId: (prefix: string) => string };

/* ---------- money ---------- */

export const MIN_AMOUNT = 1000;

/** Placeholder pricing: 1.5% per transaction, minimum ₦500, capped at ₦25,000. */
export function alarinaFee(amount: number) {
  if (amount <= 0) return 0;
  return Math.min(25000, Math.max(500, Math.round(amount * 0.015)));
}

export function formatNaira(amount: number) {
  return "₦" + amount.toLocaleString("en-NG");
}

/** How long the buyer has to check a delivery before the seller can claim the money. */
export const CLAIM_AFTER_DAYS = 3;

/** When the seller may claim the money, or null when there is no delivery waiting. */
export function claimableFrom(t: Transaction) {
  if (t.status !== "delivered" || !t.deliveredAt) return null;
  return new Date(Date.parse(t.deliveredAt) + CLAIM_AFTER_DAYS * 24 * 60 * 60 * 1000);
}

/* ---------- helpers ---------- */

export function otherRole(role: Role): Role {
  return role === "buyer" ? "seller" : "buyer";
}

const allow = (deal: Transaction): RuleResult => ({ ok: true, deal });
const refuse = (error: string): RuleResult => ({ ok: false, error });

/** The longest text we keep. The database has the same limits. */
const MAX_LENGTH = { name: 100, title: 120, description: 5000, note: 1000, reason: 200, message: 5000 };

/** Names the first text that is too long, or null when they all fit. */
function lengthProblem(texts: Partial<Record<keyof typeof MAX_LENGTH, string>>) {
  for (const [what, text] of Object.entries(texts)) {
    const max = MAX_LENGTH[what as keyof typeof MAX_LENGTH];
    if (text.length > max) return `Keep the ${what} under ${max} characters.`;
  }
  return null;
}

/** Says what is wrong with an amount and delivery time, or null when they are fine. */
function termsProblem(amount: number, days: number) {
  if (!Number.isSafeInteger(amount)) return "Enter the amount in whole naira.";
  if (amount < MIN_AMOUNT) return `The amount must be at least ${formatNaira(MIN_AMOUNT)}.`;
  if (!Number.isSafeInteger(days) || days < 1 || days > 365) {
    return "Enter a delivery time between 1 and 365 days.";
  }
  return null;
}

function withEvent(
  t: Transaction,
  ctx: Context,
  by: ActivityEvent["by"],
  text: string,
): Transaction {
  return { ...t, events: [...t.events, { id: ctx.newId("e_"), at: ctx.at, by, text }] };
}

/** Closes the open offer, if there is one, with the given status. */
function closeOffer(offers: Offer[], status: Offer["status"]) {
  return offers.map((o) => (o.status === "pending" ? { ...o, status } : o));
}

/** Why this side can't answer the latest offer, or null when they can. */
function answerProblem(t: Transaction, as: Role) {
  if (t.status !== "negotiating") return "This deal is no longer being negotiated.";
  const last = t.offers.at(-1);
  if (last?.status !== "pending") return "There is no open offer to answer.";
  if (as !== otherRole(last.by)) return "Wait for the other side to answer your offer.";
  return null;
}

/* ---------- agreeing on terms ---------- */

export function createDeal(input: NewDeal, ctx: Context): RuleResult {
  const { role, amount, days, note, title, description } = input;
  const me = input.myName.trim();
  const other = input.counterpartyName.trim();
  if (!title.trim()) return refuse("Give the transaction a short title.");
  if (!other) return refuse(`Enter the ${otherRole(role)}'s name.`);
  if (me.toLowerCase() === other.toLowerCase()) {
    return refuse("You can't be both the buyer and the seller.");
  }
  const problem =
    termsProblem(amount, days) ?? lengthProblem({ title, description, note, name: other });
  if (problem) return refuse(problem);

  const deal: Transaction = {
    id: ctx.newId("tx_"),
    title: title.trim(),
    description,
    buyerName: role === "buyer" ? me : other,
    sellerName: role === "seller" ? me : other,
    createdBy: role,
    amount,
    fee: alarinaFee(amount),
    days,
    status: "negotiating",
    createdAt: ctx.at,
    offers: [
      { id: ctx.newId("o_"), by: role, amount, days, note, status: "pending", at: ctx.at },
    ],
    events: [],
  };
  return allow(
    withEvent(
      deal,
      ctx,
      role,
      `Created the transaction and offered ${formatNaira(amount)} for delivery in ${days} days.`,
    ),
  );
}

export function respondToOffer(
  t: Transaction,
  as: Role,
  response: "accept" | "decline",
  ctx: Context,
): RuleResult {
  const problem = answerProblem(t, as);
  if (problem) return refuse(problem);
  const { amount, days } = t.offers.at(-1)!;

  if (response === "decline") {
    return allow(
      withEvent(
        { ...t, offers: closeOffer(t.offers, "declined"), status: "cancelled" },
        ctx,
        as,
        "Declined the offer. The transaction was closed.",
      ),
    );
  }
  return allow(
    withEvent(
      {
        ...t,
        offers: closeOffer(t.offers, "accepted"),
        amount,
        fee: alarinaFee(amount),
        days,
        status: "awaiting_payment",
      },
      ctx,
      as,
      `Accepted the offer of ${formatNaira(amount)} for ${days} days. Terms are agreed.`,
    ),
  );
}

export function counterOffer(
  t: Transaction,
  as: Role,
  terms: { amount: number; days: number; note: string },
  ctx: Context,
): RuleResult {
  const { amount, days, note } = terms;
  const problem = answerProblem(t, as) ?? termsProblem(amount, days) ?? lengthProblem({ note });
  if (problem) return refuse(problem);
  const offer: Offer = {
    id: ctx.newId("o_"), by: as, amount, days, note, status: "pending", at: ctx.at,
  };
  return allow(
    withEvent(
      {
        ...t,
        offers: [...closeOffer(t.offers, "countered"), offer],
        amount,
        fee: alarinaFee(amount),
        days,
      },
      ctx,
      as,
      `Sent a counter-offer of ${formatNaira(amount)} for ${days} days.`,
    ),
  );
}

/** Only before payment. Once money is held, a dispute is the way out. */
export function cancelDeal(t: Transaction, as: Role, ctx: Context): RuleResult {
  if (t.status !== "negotiating" && t.status !== "awaiting_payment") {
    return refuse("A deal can only be cancelled before payment.");
  }
  return allow(
    withEvent(
      { ...t, offers: closeOffer(t.offers, "withdrawn"), status: "cancelled" },
      ctx,
      as,
      "Cancelled the transaction before payment.",
    ),
  );
}

/* ---------- payment and delivery ---------- */

export function fundDeal(t: Transaction, as: Role, ctx: Context): RuleResult {
  if (as !== "buyer") return refuse("Only the buyer can pay.");
  if (t.status !== "awaiting_payment") return refuse("This deal isn't waiting for a payment.");
  const paid = withEvent(
    { ...t, status: "in_progress" },
    ctx,
    "buyer",
    `Paid ${formatNaira(t.amount + t.fee)} into Alarina (simulated).`,
  );
  return allow(
    withEvent(
      paid,
      ctx,
      "alarina",
      `Holding ${formatNaira(t.amount)} until the buyer confirms delivery. The seller can start work.`,
    ),
  );
}

export function markDelivered(t: Transaction, as: Role, note: string, ctx: Context): RuleResult {
  if (as !== "seller") return refuse("Only the seller can mark a deal as delivered.");
  if (t.status !== "in_progress") return refuse("This deal isn't waiting for a delivery.");
  const problem = lengthProblem({ note });
  if (problem) return refuse(problem);
  return allow(
    withEvent(
      { ...t, status: "delivered", deliveryNote: note, deliveredAt: ctx.at },
      ctx,
      "seller",
      `Marked the work as delivered${note ? `: “${note}”` : "."}`,
    ),
  );
}

export function confirmDelivery(t: Transaction, as: Role, ctx: Context): RuleResult {
  if (as !== "buyer") return refuse("Only the buyer can release the payment.");
  if (t.status !== "delivered") return refuse("There is no delivery to confirm.");
  return allow(
    release(t, ctx, "buyer", "Confirmed delivery and approved the release of payment."),
  );
}

/** The way out when the buyer goes quiet. A dispute stops it, because the deal is no longer "delivered". */
export function claimPayment(t: Transaction, as: Role, ctx: Context): RuleResult {
  if (as !== "seller") return refuse("Only the seller can claim the payment.");
  const from = claimableFrom(t);
  if (!from) return refuse("There is no delivery waiting for an answer.");
  if (Date.parse(ctx.at) < from.getTime()) {
    return refuse(`You can claim the payment ${CLAIM_AFTER_DAYS} days after delivery.`);
  }
  return allow(
    release(
      t,
      ctx,
      "seller",
      `Claimed the payment. The buyer didn't answer within ${CLAIM_AFTER_DAYS} days of delivery.`,
    ),
  );
}

/** Finishes a deal in the seller's favour, and records who asked for it. */
function release(t: Transaction, ctx: Context, by: Role, why: string) {
  return withEvent(
    withEvent({ ...t, status: "completed" }, ctx, by, why),
    ctx,
    "alarina",
    `Released ${formatNaira(t.amount)} to ${t.sellerName} (simulated).`,
  );
}

/* ---------- disputes ---------- */

export function openDispute(
  t: Transaction,
  as: Role,
  reason: string,
  details: string,
  ctx: Context,
): RuleResult {
  if (t.status !== "in_progress" && t.status !== "delivered") {
    return refuse("A dispute can only be opened while the payment is held.");
  }
  if (!reason.trim()) return refuse("Say what went wrong.");
  const problem = lengthProblem({ reason, message: details });
  if (problem) return refuse(problem);
  const { at } = ctx;
  const dispute: Dispute = {
    reason,
    openedBy: as,
    at,
    messages: [
      { id: ctx.newId("m_"), at, by: as, text: details || reason },
      {
        id: ctx.newId("m_"),
        at,
        by: "alarina",
        text: "We've paused the payment and opened a case. Both parties can add evidence here, and a reviewer will respond within 2 business days.",
      },
    ],
  };
  const opened = withEvent(
    { ...t, status: "disputed", dispute },
    ctx,
    as,
    `Opened a dispute: ${reason}.`,
  );
  return allow(
    withEvent(opened, ctx, "alarina", "Payment is on hold while the dispute is reviewed."),
  );
}

export function addDisputeMessage(
  t: Transaction,
  as: Role,
  text: string,
  ctx: Context,
): RuleResult {
  if (t.status !== "disputed" || !t.dispute) return refuse("This deal has no open dispute.");
  if (!text.trim()) return refuse("Write a message first.");
  const problem = lengthProblem({ message: text });
  if (problem) return refuse(problem);
  const message = { id: ctx.newId("m_"), at: ctx.at, by: as, text: text.trim() };
  return allow({
    ...t,
    dispute: { ...t.dispute, messages: [...t.dispute.messages, message] },
  });
}

/** Ends a dispute. The buyer and the seller can never decide their own case. */
export function resolveDispute(
  t: Transaction,
  as: Role | "admin",
  outcome: "released" | "refunded",
  ctx: Context,
): RuleResult {
  if (as !== "admin") return refuse("Only an Alarina reviewer can decide a dispute.");
  if (t.status !== "disputed" || !t.dispute) return refuse("This deal has no open dispute.");
  const text =
    outcome === "released"
      ? `Dispute resolved in the seller's favour. Released ${formatNaira(t.amount)} to ${t.sellerName} (simulated).`
      : `Dispute resolved in the buyer's favour. Refunded ${formatNaira(t.amount + t.fee)} to ${t.buyerName}, including the fee (simulated).`;
  const message: ActivityEvent = { id: ctx.newId("m_"), at: ctx.at, by: "alarina", text };
  return allow(
    withEvent(
      {
        ...t,
        status: outcome === "released" ? "completed" : "cancelled",
        dispute: { ...t.dispute, outcome, messages: [...t.dispute.messages, message] },
      },
      ctx,
      "alarina",
      text,
    ),
  );
}

/* ---------- one door for every move ---------- */

/** Runs the rule for a move. The server and the demo both come through here. */
export function makeMove(t: Transaction, as: Role | "admin", move: Move, ctx: Context): RuleResult {
  if (move.type === "resolve") return resolveDispute(t, as, move.outcome, ctx);
  if (as === "admin") return refuse("A reviewer can only decide disputes.");
  switch (move.type) {
    case "accept":
    case "decline":
      return respondToOffer(t, as, move.type, ctx);
    case "counter":
      return counterOffer(t, as, move, ctx);
    case "cancel":
      return cancelDeal(t, as, ctx);
    case "pay":
      return fundDeal(t, as, ctx);
    case "deliver":
      return markDelivered(t, as, move.note, ctx);
    case "confirm":
      return confirmDelivery(t, as, ctx);
    case "claim":
      return claimPayment(t, as, ctx);
    case "dispute":
      return openDispute(t, as, move.reason, move.details, ctx);
    case "message":
      return addDisputeMessage(t, as, move.text, ctx);
  }
}
