"use client";

import useSWR from "swr";
import type { MyDeal } from "@/server/deals";
import { accessToken, useUser, type User } from "./auth";
import type { Move, NewDeal, Role, Transaction } from "./deal-rules";
import { createTransaction, moveTransaction, useTransaction, useTransactions } from "./store";

/*
 * Where the screens get their deals. Real accounts use our API. The demo account uses the
 * browser's own storage. The screens don't need to know which one it is.
 */

/** Demo deals have no version, because only one browser can change them. */
export type Deal = Omit<MyDeal, "version"> & { version?: number };

const OFFLINE = "We couldn't reach Alarina. Check your connection and try again.";

async function api<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${await accessToken()}`, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  }).catch(() => null);
  const answer = await response?.json().catch(() => null);
  if (!response?.ok) throw new Error(answer?.error ?? OFFLINE);
  return answer;
}

// The other person can act at any time, so look again every few seconds and when the tab is reopened.
const live = { refreshInterval: 10_000 };

/** The account is part of the key, so one person's deals never show up for the next person. */
const keyFor = (user: User | null | undefined, path: string) =>
  user && !user.isDemo ? [path, user.id] : null;
const load = <T>([path]: string[]) => api<T>(path);

const demoDeal = (t: Transaction, user: User): Deal => ({
  ...t,
  role: t.buyerName === user.name ? "buyer" : t.sellerName === user.name ? "seller" : t.createdBy,
});

/** All my deals, or undefined while they load. */
export function useDeals(): { deals?: Deal[]; error?: string } {
  const user = useUser();
  const demo = useTransactions();
  const { data, error } = useSWR(keyFor(user, "/api/deals"), load<Deal[]>, live);
  if (user?.isDemo) return { deals: demo.map((t) => demoDeal(t, user)) };
  return { deals: data, error: error?.message };
}

/** One deal, and a way to make a move on it. `send` returns an error to show, or null. */
export function useDeal(id: string): {
  deal?: Deal;
  error?: string;
  send: (move: Move, as: Role | "admin") => Promise<string | null>;
} {
  const user = useUser();
  const demo = useTransaction(id);
  const path = `/api/deals/${encodeURIComponent(id)}`;
  const { data, error, mutate } = useSWR(keyFor(user, path), load<Deal>, live);

  if (user?.isDemo) {
    return {
      deal: demo && demoDeal(demo, user),
      error: demo ? undefined : "We couldn't find that deal.",
      send: async (move, as) => {
        const result = moveTransaction(id, as, move);
        return result.ok ? null : result.error;
      },
    };
  }
  return {
    deal: data,
    error: error?.message,
    send: async (move) => {
      try {
        const next = api<Deal>(`${path}/moves`, { ...move, version: data?.version });
        await mutate(next, { revalidate: false });
        return null;
      } catch (error) {
        void mutate(); // the deal may have moved on, so show where it is now
        return (error as Error).message;
      }
    },
  };
}

type Outcome = { id: string; error?: undefined } | { error: string };

export async function startDeal(user: User, input: Omit<NewDeal, "myName">): Promise<Outcome> {
  if (user.isDemo) {
    const result = createTransaction({ ...input, myName: user.name });
    return result.ok ? { id: result.deal.id } : { error: result.error };
  }
  return api<{ id: string }>("/api/deals", input).catch((error: Error) => ({ error: error.message }));
}

export async function joinDeal(code: string): Promise<Outcome> {
  return api<{ id: string }>("/api/invites", { code }).catch((error: Error) => ({ error: error.message }));
}
