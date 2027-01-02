import { createHash, createHmac, randomUUID } from "node:crypto";
import {
  createDeal,
  makeMove,
  type Context,
  type Move,
  type NewDeal,
  type Role,
  type RuleResult,
  type Transaction,
} from "@/lib/deal-rules";
import type { Account } from "./api";
import { ApiError } from "./api-error";
import { call, isAdmin, loadDeal, loadDeals, type DealRow } from "./db";

/** A deal as one person sees it. Nothing here identifies the other person's account. */
export type MyDeal = Transaction & {
  role: Role | "admin";
  /** Sent back with every move, so we can tell if the deal changed in the meantime. */
  version: number;
  /** For the creator, until the other person joins. */
  inviteCode?: string;
};

/* ---------- reading ---------- */

export async function listDeals(me: Account): Promise<MyDeal[]> {
  const rows = await loadDeals(me.id);
  return rows.map((row) => view(row, row.buyer_id === me.id ? "buyer" : "seller"));
}

export async function openDeal(me: Account, id: string): Promise<MyDeal> {
  const { row, role } = await find(me, id);
  return view(row, role);
}

/** Finds a deal and which side I'm on. Strangers get the same answer as for a deal that doesn't exist. */
async function find(me: Account, id: string): Promise<{ row: DealRow; role: Role | "admin" }> {
  const row = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id) ? await loadDeal(id) : undefined;
  if (row?.buyer_id === me.id) return { row, role: "buyer" };
  if (row?.seller_id === me.id) return { row, role: "seller" };
  if (row?.disputes && (await isAdmin(me.id))) return { row, role: "admin" };
  throw new ApiError(404, "We couldn't find that deal.");
}

/* ---------- writing ---------- */

const context = (): Context => ({ at: new Date().toISOString(), newId: () => randomUUID() });

function allowed(result: RuleResult) {
  if (!result.ok) throw new ApiError(422, result.error);
  return result.deal;
}

export async function startDeal(me: Account, input: Omit<NewDeal, "myName">): Promise<MyDeal> {
  const deal = allowed(createDeal({ ...input, myName: me.name }, context()));
  await call("create_deal", {
    p_user: me.id,
    p_invite_hash: hash(inviteCode(deal.id)),
    p_deal: deal,
  });
  return openDeal(me, deal.id);
}

export async function joinDeal(me: Account, code: string) {
  return {
    id: await call("join_deal", { p_user: me.id, p_invite_hash: hash(code), p_name: me.name }),
  };
}

export async function moveDeal(me: Account, id: string, version: number, move: Move) {
  const { row, role } = await find(me, id);
  if (row.version !== version) {
    throw new ApiError(409, "This deal has just changed. Look at it again before you continue.");
  }
  const before = toDeal(row);
  const after = allowed(makeMove(before, role, move, context()));
  // The database checks the version again, in case someone else saves at this very moment.
  await call("save_deal", {
    p_id: id,
    p_version: version,
    p_actor: me.id,
    p_change: {
      ...after,
      events: after.events.slice(before.events.length),
      dispute: after.dispute && {
        ...after.dispute,
        messages: after.dispute.messages.slice(before.dispute?.messages.length ?? 0),
      },
    },
  });
  return openDeal(me, id);
}

/* ---------- invites ---------- */

/*
 * The code is calculated from the deal's id and our secret key, so we can show the creator the
 * same link again without storing it. The database only knows its hash, and wipes that when the
 * link is used.
 */
const inviteCode = (dealId: string) =>
  createHmac("sha256", process.env.SUPABASE_SECRET_KEY!).update(`invite:${dealId}`).digest("base64url");
const hash = (code: string) => createHash("sha256").update(code).digest("hex");

/* ---------- from the database's shape to ours ---------- */

function view(row: DealRow, role: Role | "admin"): MyDeal {
  const open = row.invite_hash !== null && row.status === "negotiating";
  return {
    ...toDeal(row),
    role,
    version: row.version,
    inviteCode: open ? inviteCode(row.id) : undefined,
  };
}

function toDeal(row: DealRow): Transaction {
  const entries = (rows: DealRow["events"]) =>
    rows.map(({ id, at, author, text }) => ({ id: String(id), at, by: author, text }));
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    buyerName: row.buyer_name,
    sellerName: row.seller_name,
    createdBy: row.created_by,
    amount: row.amount,
    fee: row.fee,
    days: row.days,
    status: row.status,
    createdAt: row.created_at,
    deliveryNote: row.delivery_note ?? undefined,
    deliveredAt: row.delivered_at ?? undefined,
    offers: row.offers.map(({ id, made_by, amount, days, note, status, at }) => ({
      id, by: made_by, amount, days, note, status, at,
    })),
    events: entries(row.events),
    dispute: row.disputes
      ? {
          reason: row.disputes.reason,
          openedBy: row.disputes.opened_by,
          at: row.disputes.opened_at,
          outcome: row.disputes.outcome ?? undefined,
          messages: entries(row.disputes.dispute_messages),
        }
      : undefined,
  };
}
