"use client";

import { useSyncExternalStore } from "react";

/*
 * Prototype data layer.
 * Everything lives in the browser's localStorage: there is no backend,
 * no real money and no real accounts. Swap this module for API calls
 * when the real product is built.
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
  status: "pending" | "accepted" | "declined" | "countered";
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
  days: number;
  status: TransactionStatus;
  offers: Offer[];
  events: ActivityEvent[];
  deliveryNote?: string;
  dispute?: Dispute;
  createdAt: string;
};

export type User = { name: string; email: string };

/* ---------- tiny localStorage-backed store ---------- */

function createStore<T>(key: string, initial: () => T, serverValue: T) {
  let cache: T | undefined;
  const listeners = new Set<() => void>();

  function get(): T {
    if (cache !== undefined) return cache;
    try {
      const raw = window.localStorage.getItem(key);
      cache = raw ? (JSON.parse(raw) as T) : initial();
    } catch {
      cache = initial();
    }
    return cache;
  }

  function set(next: T) {
    cache = next;
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* storage full or blocked: keep in memory */
    }
    listeners.forEach((l) => l());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) {
        cache = undefined;
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  function use(): T {
    return useSyncExternalStore(subscribe, get, () => serverValue);
  }

  return { get, set, use };
}

const NO_TRANSACTIONS: Transaction[] = [];

const transactionStore = createStore<Transaction[]>(
  "alarina.transactions.v2",
  seedTransactions,
  NO_TRANSACTIONS,
);

const userStore = createStore<User | null>("alarina.user.v1", () => null, null);

const subscribeNothing = () => () => {};

/** False during server render and hydration, true once running in the browser. */
export function useHydrated() {
  return useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
}

export const useTransactions = transactionStore.use;
export const useUser = userStore.use;

export function useTransaction(id: string) {
  return useTransactions().find((t) => t.id === id);
}

export function signIn(user: User) {
  userStore.set(user);
}

export function signOut() {
  userStore.set(null);
}

export function resetDemoData() {
  transactionStore.set(seedTransactions());
}

/* ---------- helpers ---------- */

export function uid(prefix = "") {
  return prefix + Math.random().toString(36).slice(2, 9);
}

const now = () => new Date().toISOString();

/** Placeholder pricing: 1.5% per transaction, minimum ₦500, capped at ₦25,000. */
export function alarinaFee(amount: number) {
  if (amount <= 0) return 0;
  return Math.min(25000, Math.max(500, Math.round(amount * 0.015)));
}

export function formatNaira(amount: number) {
  return "₦" + amount.toLocaleString("en-NG");
}

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const statusLabels: Record<TransactionStatus, string> = {
  negotiating: "Negotiating",
  awaiting_payment: "Awaiting payment",
  in_progress: "In progress",
  delivered: "Delivered",
  disputed: "In dispute",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function otherRole(role: Role): Role {
  return role === "buyer" ? "seller" : "buyer";
}

export function partyName(t: Transaction, role: Role | "alarina") {
  if (role === "alarina") return "Alarina";
  return role === "buyer" ? t.buyerName : t.sellerName;
}

/* ---------- actions ---------- */

function update(id: string, fn: (t: Transaction) => Transaction) {
  transactionStore.set(
    transactionStore.get().map((t) => (t.id === id ? fn(t) : t)),
  );
}

function withEvent(
  t: Transaction,
  by: ActivityEvent["by"],
  text: string,
): Transaction {
  return {
    ...t,
    events: [...t.events, { id: uid("e_"), at: now(), by, text }],
  };
}

export function createTransaction(input: {
  title: string;
  description: string;
  role: Role;
  myName: string;
  counterpartyName: string;
  amount: number;
  days: number;
  note: string;
}): string {
  const id = uid("tx_");
  const buyerName = input.role === "buyer" ? input.myName : input.counterpartyName;
  const sellerName = input.role === "seller" ? input.myName : input.counterpartyName;
  const at = now();
  const tx: Transaction = {
    id,
    title: input.title,
    description: input.description,
    buyerName,
    sellerName,
    createdBy: input.role,
    amount: input.amount,
    days: input.days,
    status: "negotiating",
    createdAt: at,
    offers: [
      {
        id: uid("o_"),
        by: input.role,
        amount: input.amount,
        days: input.days,
        note: input.note,
        status: "pending",
        at,
      },
    ],
    events: [
      {
        id: uid("e_"),
        at,
        by: input.role,
        text: `Created the transaction and offered ${formatNaira(input.amount)} for delivery in ${input.days} days.`,
      },
    ],
  };
  transactionStore.set([tx, ...transactionStore.get()]);
  return id;
}

export function respondToOffer(
  id: string,
  as: Role,
  response: "accept" | "decline",
) {
  update(id, (t) => {
    const offers = [...t.offers];
    const last = offers[offers.length - 1];
    if (!last || last.status !== "pending" || last.by === as) return t;
    offers[offers.length - 1] = {
      ...last,
      status: response === "accept" ? "accepted" : "declined",
    };
    if (response === "accept") {
      return withEvent(
        {
          ...t,
          offers,
          amount: last.amount,
          days: last.days,
          status: "awaiting_payment",
        },
        as,
        `Accepted the offer of ${formatNaira(last.amount)} for ${last.days} days. Terms are agreed.`,
      );
    }
    return withEvent(
      { ...t, offers, status: "cancelled" },
      as,
      "Declined the offer. The transaction was closed.",
    );
  });
}

export function counterOffer(
  id: string,
  as: Role,
  amount: number,
  days: number,
  note: string,
) {
  update(id, (t) => {
    const offers = t.offers.map((o, i) =>
      i === t.offers.length - 1 && o.status === "pending"
        ? { ...o, status: "countered" as const }
        : o,
    );
    offers.push({
      id: uid("o_"),
      by: as,
      amount,
      days,
      note,
      status: "pending",
      at: now(),
    });
    return withEvent(
      { ...t, offers },
      as,
      `Sent a counter-offer of ${formatNaira(amount)} for ${days} days.`,
    );
  });
}

export function fundTransaction(id: string) {
  update(id, (t) => {
    if (t.status !== "awaiting_payment") return t;
    const total = t.amount + alarinaFee(t.amount);
    const funded = withEvent(
      { ...t, status: "in_progress" },
      "buyer",
      `Paid ${formatNaira(total)} into Alarina (simulated).`,
    );
    return withEvent(
      funded,
      "alarina",
      `Holding ${formatNaira(t.amount)} until the buyer confirms delivery. The seller can start work.`,
    );
  });
}

export function markDelivered(id: string, note: string) {
  update(id, (t) =>
    t.status !== "in_progress"
      ? t
      : withEvent(
          { ...t, status: "delivered", deliveryNote: note },
          "seller",
          `Marked the work as delivered${note ? `: “${note}”` : "."}`,
        ),
  );
}

export function confirmDelivery(id: string) {
  update(id, (t) => {
    if (t.status !== "delivered") return t;
    const done = withEvent(
      { ...t, status: "completed" },
      "buyer",
      "Confirmed delivery and approved the release of payment.",
    );
    return withEvent(
      done,
      "alarina",
      `Released ${formatNaira(t.amount)} to ${t.sellerName} (simulated).`,
    );
  });
}

export function openDispute(id: string, as: Role, reason: string, details: string) {
  update(id, (t) => {
    if (t.status !== "in_progress" && t.status !== "delivered") return t;
    const at = now();
    const opened = withEvent(
      {
        ...t,
        status: "disputed",
        dispute: {
          reason,
          openedBy: as,
          at,
          messages: [
            { id: uid("m_"), at, by: as, text: details || reason },
            {
              id: uid("m_"),
              at,
              by: "alarina",
              text: "We've paused the payment and opened a case. Both parties can add evidence here, and a reviewer will respond within 2 business days.",
            },
          ],
        },
      },
      as,
      `Opened a dispute: ${reason}.`,
    );
    return withEvent(opened, "alarina", "Payment is on hold while the dispute is reviewed.");
  });
}

export function addDisputeMessage(id: string, as: Role, text: string) {
  update(id, (t) =>
    !t.dispute
      ? t
      : {
          ...t,
          dispute: {
            ...t.dispute,
            messages: [
              ...t.dispute.messages,
              { id: uid("m_"), at: now(), by: as, text },
            ],
          },
        },
  );
}

/** Demo only: plays the part of the Alarina reviewer. */
export function resolveDispute(id: string, outcome: "released" | "refunded") {
  update(id, (t) => {
    if (!t.dispute) return t;
    const text =
      outcome === "released"
        ? `Dispute resolved in the seller's favour. Released ${formatNaira(t.amount)} to ${t.sellerName} (simulated).`
        : `Dispute resolved in the buyer's favour. Refunded ${formatNaira(t.amount)} to ${t.buyerName} (simulated).`;
    return withEvent(
      {
        ...t,
        status: outcome === "released" ? "completed" : "cancelled",
        dispute: {
          ...t.dispute,
          outcome,
          messages: [
            ...t.dispute.messages,
            { id: uid("m_"), at: now(), by: "alarina", text },
          ],
        },
      },
      "alarina",
      text,
    );
  });
}

export function cancelTransaction(id: string, as: Role) {
  update(id, (t) =>
    t.status !== "negotiating" && t.status !== "awaiting_payment"
      ? t
      : withEvent({ ...t, status: "cancelled" }, as, "Cancelled the transaction before payment."),
  );
}

/* ---------- seed data ---------- */

function daysAgo(n: number, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

function seedTransactions(): Transaction[] {
  return [
    {
      id: "tx_website",
      title: "Website redesign",
      description:
        "Full redesign of a five-page marketing site, including mobile layouts and handover of design files.",
      buyerName: "Alex Morgan",
      sellerName: "Studio North",
      createdBy: "buyer",
      amount: 250000,
      days: 14,
      status: "in_progress",
      createdAt: daysAgo(6),
      offers: [
        { id: "o_w1", by: "buyer", amount: 220000, days: 14, note: "Five pages plus mobile.", status: "countered", at: daysAgo(6) },
        { id: "o_w2", by: "seller", amount: 250000, days: 14, note: "Includes two rounds of revisions.", status: "accepted", at: daysAgo(5) },
      ],
      events: [
        { id: "e_w1", at: daysAgo(6), by: "buyer", text: "Created the transaction and offered ₦220,000 for delivery in 14 days." },
        { id: "e_w2", at: daysAgo(5), by: "seller", text: "Sent a counter-offer of ₦250,000 for 14 days." },
        { id: "e_w3", at: daysAgo(5, 14), by: "buyer", text: "Accepted the offer of ₦250,000 for 14 days. Terms are agreed." },
        { id: "e_w4", at: daysAgo(4), by: "buyer", text: "Paid ₦253,750 into Alarina (simulated)." },
        { id: "e_w5", at: daysAgo(4), by: "alarina", text: "Holding ₦250,000 until the buyer confirms delivery. The seller can start work." },
      ],
    },
    {
      id: "tx_laptop",
      title: "Used MacBook Pro 14”",
      description: "2023 model, 16GB RAM, 512GB. Includes original charger and box. Delivery within Lagos.",
      buyerName: "Alex Morgan",
      sellerName: "Tunde Bakare",
      createdBy: "seller",
      amount: 1150000,
      days: 3,
      status: "negotiating",
      createdAt: daysAgo(1),
      offers: [
        { id: "o_l1", by: "seller", amount: 1200000, days: 3, note: "Battery health 94%.", status: "countered", at: daysAgo(1) },
        { id: "o_l2", by: "buyer", amount: 1100000, days: 3, note: "Would you take ₦1.1m?", status: "countered", at: daysAgo(1, 15) },
        { id: "o_l3", by: "seller", amount: 1150000, days: 3, note: "Meet in the middle at ₦1.15m, delivery included.", status: "pending", at: daysAgo(0, 9) },
      ],
      events: [
        { id: "e_l1", at: daysAgo(1), by: "seller", text: "Created the transaction and offered ₦1,200,000 for delivery in 3 days." },
        { id: "e_l2", at: daysAgo(1, 15), by: "buyer", text: "Sent a counter-offer of ₦1,100,000 for 3 days." },
        { id: "e_l3", at: daysAgo(0, 9), by: "seller", text: "Sent a counter-offer of ₦1,150,000 for 3 days." },
      ],
    },
    {
      id: "tx_logo",
      title: "Logo and brand kit",
      description: "Primary logo, two variations, colour palette and a one-page brand guide.",
      buyerName: "Chioma Eze",
      sellerName: "Alex Morgan",
      createdBy: "buyer",
      amount: 85000,
      days: 7,
      status: "completed",
      createdAt: daysAgo(20),
      deliveryNote: "Final files shared via Google Drive link in chat.",
      offers: [
        { id: "o_g1", by: "buyer", amount: 85000, days: 7, note: "", status: "accepted", at: daysAgo(20) },
      ],
      events: [
        { id: "e_g1", at: daysAgo(20), by: "buyer", text: "Created the transaction and offered ₦85,000 for delivery in 7 days." },
        { id: "e_g2", at: daysAgo(20, 15), by: "seller", text: "Accepted the offer of ₦85,000 for 7 days. Terms are agreed." },
        { id: "e_g3", at: daysAgo(19), by: "buyer", text: "Paid ₦86,275 into Alarina (simulated)." },
        { id: "e_g4", at: daysAgo(13), by: "seller", text: "Marked the work as delivered: “Final files shared via Google Drive link in chat.”" },
        { id: "e_g5", at: daysAgo(12), by: "buyer", text: "Confirmed delivery and approved the release of payment." },
        { id: "e_g6", at: daysAgo(12), by: "alarina", text: "Released ₦85,000 to Alex Morgan (simulated)." },
      ],
    },
  ];
}
