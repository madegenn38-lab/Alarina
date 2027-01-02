import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Offer, Role, TransactionStatus } from "@/lib/deal-rules";
import { ApiError } from "./api-error";

/*
 * The only file that holds the secret key. It can read every table, but it can only write
 * through the three functions in 0001_deals.sql.
 */

type Entry = { id: number; author: Role | "alarina"; text: string; at: string };

/** A deal as the database stores it. */
export type DealRow = {
  id: string;
  title: string;
  description: string;
  buyer_id: string | null;
  seller_id: string | null;
  buyer_name: string;
  seller_name: string;
  created_by: Role;
  amount: number;
  fee: number;
  days: number;
  status: TransactionStatus;
  delivery_note: string | null;
  delivered_at: string | null;
  invite_hash: string | null;
  version: number;
  created_at: string;
  offers: (Omit<Offer, "by"> & { made_by: Role })[];
  events: Entry[];
  disputes: {
    reason: string;
    opened_by: Role;
    opened_at: string;
    outcome: "released" | "refunded" | null;
    dispute_messages: Entry[];
  } | null;
};

let client: SupabaseClient | undefined;

function db() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new ApiError(503, "Accounts aren't set up on this copy of Alarina.");
  return (client ??= createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }));
}

/** Asks Supabase whose login token this is. Null when it is fake, expired or logged out. */
export async function findUser(token: string) {
  const { data, error } = await db().auth.getUser(token);
  if (data.user) return data.user;
  if (error?.status && error.status < 500) return null;
  throw error;
}

const selectDeals = () =>
  db()
    .from("deals")
    .select("*, offers(*), events(*), disputes(*, dispute_messages(*))")
    .order("created_at", { ascending: false })
    .order("at", { referencedTable: "offers" })
    .order("id", { referencedTable: "events" })
    .order("id", { referencedTable: "disputes.dispute_messages" });

export async function loadDeals(userId: string) {
  const { data, error } = await selectDeals()
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
    .overrideTypes<DealRow[], { merge: false }>();
  if (error) throw error;
  return data;
}

export async function loadDeal(id: string): Promise<DealRow | undefined> {
  const { data, error } = await selectDeals()
    .eq("id", id)
    .overrideTypes<DealRow[], { merge: false }>();
  if (error) throw error;
  return data[0];
}

export async function isAdmin(userId: string) {
  const { data, error } = await db().from("admins").select().eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data !== null;
}

/** Runs one of our database functions. */
export async function call(
  name: "create_deal" | "join_deal" | "save_deal",
  args: Record<string, unknown>,
): Promise<unknown> {
  const { data, error } = await db().rpc(name, args);
  if (error) throw error;
  return data;
}
