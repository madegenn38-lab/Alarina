import { describe, expect, it } from "vitest";
import {
  addDisputeMessage,
  alarinaFee,
  cancelDeal,
  claimPayment,
  confirmDelivery,
  counterOffer,
  createDeal,
  fundDeal,
  markDelivered,
  openDispute,
  resolveDispute,
  respondToOffer,
  type Context,
  type NewDeal,
  type Role,
  type RuleResult,
  type Transaction,
  type TransactionStatus,
} from "./deal-rules";

let count = 0;
const ctx: Context = {
  at: "2026-12-30T10:00:00.000Z",
  newId: (prefix) => `${prefix}${++count}`,
};

/** The same context, some days after everything else happened. */
const later = (days: number): Context => ({
  ...ctx,
  at: new Date(Date.parse(ctx.at) + days * 24 * 60 * 60 * 1000).toISOString(),
});

const input: NewDeal = {
  title: "Website redesign",
  description: "Five pages",
  role: "buyer",
  myName: "Bola",
  counterpartyName: "Sade",
  amount: 100_000,
  days: 7,
  note: "",
};
const terms = { amount: 90_000, days: 5, note: "" };

/** Unwraps an allowed move, and freezes it so any rule that edits a deal in place throws. */
function ok(result: RuleResult): Transaction {
  if (!result.ok) throw new Error(`Refused: ${result.error}`);
  return deepFreeze(result.deal);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

/** Walks a new deal to a stage using only allowed moves. The buyer makes the first offer. */
function dealAt(status: TransactionStatus): Transaction {
  const negotiating = ok(createDeal(input, ctx));
  if (status === "negotiating") return negotiating;
  if (status === "cancelled") return ok(cancelDeal(negotiating, "buyer", ctx));
  const agreed = ok(respondToOffer(negotiating, "seller", "accept", ctx));
  if (status === "awaiting_payment") return agreed;
  const funded = ok(fundDeal(agreed, "buyer", ctx));
  if (status === "in_progress") return funded;
  if (status === "disputed") return ok(openDispute(funded, "buyer", "Not delivered", "", ctx));
  const delivered = ok(markDelivered(funded, "seller", "Sent", ctx));
  if (status === "delivered") return delivered;
  return ok(confirmDelivery(delivered, "buyer", ctx));
}

const stages: TransactionStatus[] = [
  "negotiating", "awaiting_payment", "in_progress", "delivered",
  "disputed", "completed", "cancelled",
];
const eventsSaying = (t: Transaction, word: string) =>
  t.events.filter((e) => e.text.includes(word)).length;

describe("who can do what, at every stage", () => {
  const actions: Record<string, (t: Transaction, as: Role) => RuleResult> = {
    accept: (t, as) => respondToOffer(t, as, "accept", ctx),
    decline: (t, as) => respondToOffer(t, as, "decline", ctx),
    counter: (t, as) => counterOffer(t, as, terms, ctx),
    cancel: (t, as) => cancelDeal(t, as, ctx),
    pay: (t, as) => fundDeal(t, as, ctx),
    deliver: (t, as) => markDelivered(t, as, "Sent", ctx),
    confirm: (t, as) => confirmDelivery(t, as, ctx),
    claim: (t, as) => claimPayment(t, as, later(3)),
    dispute: (t, as) => openDispute(t, as, "Not delivered", "", ctx),
    message: (t, as) => addDisputeMessage(t, as, "Here is proof", ctx),
    resolve: (t, as) => resolveDispute(t, as, "released", ctx),
  };

  // The complete list. Any combination that isn't here must be refused.
  const allowed = new Set([
    "seller accept negotiating",
    "seller decline negotiating",
    "seller counter negotiating",
    "buyer cancel negotiating",
    "seller cancel negotiating",
    "buyer cancel awaiting_payment",
    "seller cancel awaiting_payment",
    "buyer pay awaiting_payment",
    "seller deliver in_progress",
    "buyer confirm delivered",
    "seller claim delivered",
    "buyer dispute in_progress",
    "seller dispute in_progress",
    "buyer dispute delivered",
    "seller dispute delivered",
    "buyer message disputed",
    "seller message disputed",
  ]);

  for (const stage of stages) {
    for (const [name, act] of Object.entries(actions)) {
      for (const role of ["buyer", "seller"] as const) {
        const move = `${role} ${name} ${stage}`;
        it(`${allowed.has(move) ? "allows" : "refuses"}: ${move}`, () => {
          expect(act(dealAt(stage), role).ok).toBe(allowed.has(move));
        });
      }
    }
  }
});

describe("creating a deal", () => {
  it.each<[string, Partial<NewDeal>]>([
    ["a blank title", { title: "  " }],
    ["no other person", { counterpartyName: " " }],
    ["the same person on both sides", { counterpartyName: " bola " }],
    ["an amount below ₦1,000", { amount: 999 }],
    ["a negative amount", { amount: -500 }],
    ["part of a naira", { amount: 1000.5 }],
    ["an amount that isn't a number", { amount: NaN }],
    ["zero days", { days: 0 }],
    ["half a day", { days: 1.5 }],
  ])("refuses %s", (_, change) => {
    expect(createDeal({ ...input, ...change }, ctx).ok).toBe(false);
  });

  it("puts each person on the right side", () => {
    expect(ok(createDeal(input, ctx))).toMatchObject({ buyerName: "Bola", sellerName: "Sade" });
    expect(ok(createDeal({ ...input, role: "seller" }, ctx))).toMatchObject({
      buyerName: "Sade",
      sellerName: "Bola",
    });
  });
});

describe("agreeing on terms", () => {
  it("passes the turn to the other side after a counter-offer", () => {
    const countered = ok(counterOffer(dealAt("negotiating"), "seller", terms, ctx));
    expect(respondToOffer(countered, "seller", "accept", ctx).ok).toBe(false);
    expect(ok(respondToOffer(countered, "buyer", "accept", ctx))).toMatchObject({
      status: "awaiting_payment",
      amount: 90_000,
      fee: 1_350,
      days: 5,
    });
  });

  it("shows the newest offer as the deal's price while people negotiate", () => {
    expect(ok(counterOffer(dealAt("negotiating"), "seller", terms, ctx))).toMatchObject({
      status: "negotiating",
      amount: 90_000,
      fee: 1_350,
      days: 5,
    });
  });

  it("refuses a counter-offer with bad terms", () => {
    const deal = dealAt("negotiating");
    expect(counterOffer(deal, "seller", { ...terms, amount: 1 }, ctx).ok).toBe(false);
    expect(counterOffer(deal, "seller", { ...terms, days: 0 }, ctx).ok).toBe(false);
  });

  // Deals saved by the first version could keep an open offer after they were cancelled.
  it("refuses every answer to an offer left open on a cancelled deal", () => {
    const stale = { ...dealAt("cancelled"), offers: dealAt("negotiating").offers };
    expect(respondToOffer(stale, "seller", "accept", ctx).ok).toBe(false);
    expect(respondToOffer(stale, "seller", "decline", ctx).ok).toBe(false);
    expect(counterOffer(stale, "seller", terms, ctx).ok).toBe(false);
  });

  // For Made to write. Hint: dealAt("cancelled") gives you a cancelled deal.
  it.todo("marks the open offer as withdrawn when the deal is cancelled");
});

describe("money", () => {
  it.each([
    [0, 0],
    [1_000, 500], // minimum
    [33_333, 500],
    [33_367, 501], // first amount above the minimum
    [100_000, 1_500],
    [1_666_600, 24_999],
    [1_666_667, 25_000], // cap
    [5_000_000, 25_000],
  ])("charges the right fee on ₦%i", (amount, fee) => {
    expect(alarinaFee(amount)).toBe(fee);
  });

  it("charges the buyer the amount plus the fee, and holds only the amount", () => {
    const [paid, held] = dealAt("in_progress").events.slice(-2);
    expect(paid.text).toContain("₦101,500");
    expect(held.text).toContain("₦100,000");
  });

  it("releases the full amount to the seller, once", () => {
    const done = dealAt("completed");
    expect(done.events.at(-1)?.text).toBe("Released ₦100,000 to Sade (simulated).");
    expect(eventsSaying(done, "Released")).toBe(1);
    expect(confirmDelivery(done, "buyer", ctx).ok).toBe(false);
  });

  it("uses the fee people agreed to, even if our prices change later", () => {
    const agreed = { ...dealAt("awaiting_payment"), fee: 700 };
    expect(ok(fundDeal(agreed, "buyer", ctx)).events.at(-2)?.text).toContain("₦100,700");
    const disputed = { ...dealAt("disputed"), fee: 700 };
    expect(ok(resolveDispute(disputed, "admin", "refunded", ctx)).events.at(-1)?.text).toContain("₦100,700");
  });
});

describe("claiming the payment when the buyer goes quiet", () => {
  it("is refused until exactly 3 days after delivery", () => {
    const delivered = dealAt("delivered");
    expect(claimPayment(delivered, "seller", later(2.999)).ok).toBe(false);
    const claimed = ok(claimPayment(delivered, "seller", later(3)));
    expect(claimed.status).toBe("completed");
    expect(eventsSaying(claimed, "Released ₦100,000 to Sade")).toBe(1);
  });

  it("is refused once the buyer has opened a dispute", () => {
    const disputed = ok(openDispute(dealAt("delivered"), "buyer", "Not as described", "", ctx));
    expect(claimPayment(disputed, "seller", later(30)).ok).toBe(false);
  });

  it("is refused after the buyer has confirmed", () => {
    expect(claimPayment(dealAt("completed"), "seller", later(30)).ok).toBe(false);
  });

  it("is refused when we don't know the delivery date", () => {
    const undated = { ...dealAt("delivered"), deliveredAt: undefined };
    expect(claimPayment(undated, "seller", later(30)).ok).toBe(false);
  });
});

describe("disputes", () => {
  it.each([
    ["released", "completed", "Released ₦100,000 to Sade"],
    ["refunded", "cancelled", "Refunded ₦101,500 to Bola, including the fee"],
  ] as const)("lets an admin decide: %s", (outcome, status, text) => {
    const closed = ok(resolveDispute(dealAt("disputed"), "admin", outcome, ctx));
    expect(closed.status).toBe(status);
    expect(closed.dispute?.outcome).toBe(outcome);
    expect(eventsSaying(closed, text)).toBe(1);
  });

  it.each(["released", "refunded"] as const)("can't be decided twice or reopened after: %s", (outcome) => {
    const closed = ok(resolveDispute(dealAt("disputed"), "admin", outcome, ctx));
    expect(resolveDispute(closed, "admin", "released", ctx).ok).toBe(false);
    expect(resolveDispute(closed, "admin", "refunded", ctx).ok).toBe(false);
    expect(addDisputeMessage(closed, "buyer", "One more thing", ctx).ok).toBe(false);
    expect(openDispute(closed, "buyer", "Not delivered", "", ctx).ok).toBe(false);
  });

  it.each(stages.filter((s) => s !== "disputed"))("an admin can't move money on a deal that is %s", (stage) => {
    expect(resolveDispute(dealAt(stage), "admin", "refunded", ctx).ok).toBe(false);
  });

  it("refuses an empty message", () => {
    expect(addDisputeMessage(dealAt("disputed"), "buyer", "   ", ctx).ok).toBe(false);
  });
});
