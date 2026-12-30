"use client";

import { useSyncExternalStore } from "react";
import * as rules from "./deal-rules";
import type {
  Context,
  NewDeal,
  Role,
  RuleResult,
  Transaction,
  TransactionStatus,
} from "./deal-rules";

/*
 * Prototype data layer.
 * Everything lives in the browser's localStorage: there is no backend,
 * no real money and no real accounts. Swap this module for API calls
 * when the real product is built.
 *
 * This file only saves and loads. Whether a move is allowed is decided in deal-rules.ts.
 */

export { alarinaFee, formatNaira, otherRole } from "./deal-rules";
export type { Role, Transaction, TransactionStatus } from "./deal-rules";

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

export function partyName(t: Transaction, role: Role | "alarina") {
  if (role === "alarina") return "Alarina";
  return role === "buyer" ? t.buyerName : t.sellerName;
}

/* ---------- actions ---------- */

const context = (): Context => ({ at: new Date().toISOString(), newId: uid });

/** Runs a rule on one deal and saves the result, unless the rule refuses. */
function apply(id: string, rule: (t: Transaction, ctx: Context) => RuleResult): RuleResult {
  const deals = transactionStore.get();
  const deal = deals.find((t) => t.id === id);
  if (!deal) return { ok: false, error: "We couldn't find that transaction." };
  const result = rule(deal, context());
  if (result.ok) transactionStore.set(deals.map((t) => (t.id === id ? result.deal : t)));
  return result;
}

export function createTransaction(input: NewDeal): RuleResult {
  const result = rules.createDeal(input, context());
  if (result.ok) transactionStore.set([result.deal, ...transactionStore.get()]);
  return result;
}

export const respondToOffer = (id: string, as: Role, response: "accept" | "decline") =>
  apply(id, (t, ctx) => rules.respondToOffer(t, as, response, ctx));

export const counterOffer = (
  id: string,
  as: Role,
  terms: { amount: number; days: number; note: string },
) => apply(id, (t, ctx) => rules.counterOffer(t, as, terms, ctx));

export const cancelTransaction = (id: string, as: Role) =>
  apply(id, (t, ctx) => rules.cancelDeal(t, as, ctx));

export const fundTransaction = (id: string, as: Role) =>
  apply(id, (t, ctx) => rules.fundDeal(t, as, ctx));

export const markDelivered = (id: string, as: Role, note: string) =>
  apply(id, (t, ctx) => rules.markDelivered(t, as, note, ctx));

export const confirmDelivery = (id: string, as: Role) =>
  apply(id, (t, ctx) => rules.confirmDelivery(t, as, ctx));

export const openDispute = (id: string, as: Role, reason: string, details: string) =>
  apply(id, (t, ctx) => rules.openDispute(t, as, reason, details, ctx));

export const addDisputeMessage = (id: string, as: Role, text: string) =>
  apply(id, (t, ctx) => rules.addDisputeMessage(t, as, text, ctx));

/** Demo only: plays the part of the Alarina reviewer. */
export const resolveDisputeAsReviewer = (id: string, outcome: "released" | "refunded") =>
  apply(id, (t, ctx) => rules.resolveDispute(t, "admin", outcome, ctx));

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
