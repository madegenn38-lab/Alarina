import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

/*
 * Runs the real migration on a real Postgres that lives in memory, then tries to break it.
 * Each test runs in a transaction that is undone at the end.
 */

const buyer = "00000000-0000-4000-8000-00000000000a";
const seller = "00000000-0000-4000-8000-00000000000b";
const stranger = "00000000-0000-4000-8000-00000000000c";
const admin = "00000000-0000-4000-8000-00000000000d";
const deal = "00000000-0000-4000-8000-000000000001";
const offer = "00000000-0000-4000-8000-0000000000f1";

const db = new PGlite();

beforeAll(async () => {
  // The parts of Supabase the migration relies on, including its habit of opening new tables.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    create schema auth;
    create table auth.users (id uuid primary key);
    insert into auth.users values ('${buyer}'), ('${seller}'), ('${stranger}'), ('${admin}');
  `);
  await db.exec(readFileSync("supabase/migrations/0001_deals.sql", "utf8"));
  await db.exec(`insert into admins values ('${admin}')`);
}, 30_000);

beforeEach(() => db.exec("begin"));
afterEach(() => db.exec("rollback"));

/** Runs something that must fail, and returns why. Undoes any half-done work, as a real request would. */
async function refusal(run: () => Promise<unknown>) {
  await db.exec("savepoint attempt");
  try {
    await run();
  } catch (error) {
    await db.exec("rollback to attempt");
    return (error as Error).message;
  }
  throw new Error("This was allowed");
}

const terms = { amount: 100_000, fee: 1_500, days: 7 };
const openOffer = { id: offer, by: "buyer", amount: 100_000, days: 7, note: "", status: "pending" };

const create = () =>
  db.query("select create_deal($1, $2, $3)", [
    buyer,
    "hash",
    {
      ...terms,
      id: deal,
      title: "Website redesign",
      description: "",
      buyerName: "Bola",
      sellerName: "Sade",
      createdBy: "buyer",
      offers: [openOffer],
      events: [{ by: "buyer", text: "Created" }],
    },
  ]);
const join = (user: string, hash = "hash") =>
  db.query("select join_deal($1, $2, $3)", [user, hash, "Sade O."]);

async function row() {
  const { rows } = await db.query<Record<string, unknown>>("select * from deals where id = $1", [deal]);
  return rows[0];
}
async function ledger() {
  const { rows } = await db.query<{ kind: string; amount: number }>(
    "select kind, amount from ledger where deal_id = $1 order by id", [deal]);
  return rows.map((r) => `${r.kind} ${r.amount}`);
}

type Change = { status: string; [key: string]: unknown };
async function save(actor: string, change: Change, version?: number) {
  const current = version ?? (await row()).version;
  return db.query("select save_deal($1, $2, $3, $4)", [
    deal, current, actor, { ...terms, offers: [], events: [], ...change },
  ]);
}

const steps: Record<string, () => Promise<unknown>> = {
  awaiting_payment: () =>
    save(seller, { status: "awaiting_payment", offers: [{ ...openOffer, status: "accepted" }] }),
  in_progress: () => save(buyer, { status: "in_progress" }),
  delivered: () => save(seller, { status: "delivered", deliveryNote: "Sent" }),
  completed: () => save(buyer, { status: "completed" }),
  cancelled: () => save(buyer, { status: "cancelled" }),
  disputed: () =>
    save(buyer, {
      status: "disputed",
      dispute: { reason: "Not delivered", openedBy: "buyer", messages: [{ by: "buyer", text: "Help" }] },
    }),
};
const routes: Record<string, string[]> = {
  negotiating: [],
  cancelled: ["cancelled"],
  awaiting_payment: ["awaiting_payment"],
  in_progress: ["awaiting_payment", "in_progress"],
  delivered: ["awaiting_payment", "in_progress", "delivered"],
  disputed: ["awaiting_payment", "in_progress", "disputed"],
  completed: ["awaiting_payment", "in_progress", "delivered", "completed"],
};
async function dealAt(status: string) {
  await create();
  await join(seller);
  for (const step of routes[status]) await steps[step]();
}
const decide = (actor: string, outcome: "released" | "refunded") =>
  save(actor, {
    status: outcome === "released" ? "completed" : "cancelled",
    dispute: { reason: "Not delivered", openedBy: "buyer", outcome, messages: [{ by: "alarina", text: outcome }] },
  });

describe("money", () => {
  it("holds the amount and the fee, then pays the seller and keeps the fee", async () => {
    await dealAt("completed");
    expect(await ledger()).toEqual(["paid_in 101500", "released 100000", "fee_earned 1500"]);
  });

  it("gives the buyer everything back on a refund, including the fee", async () => {
    await dealAt("disputed");
    await decide(admin, "refunded");
    expect(await ledger()).toEqual(["paid_in 101500", "refunded 101500"]);
  });

  it("releases once when two clicks arrive with the same version", async () => {
    await dealAt("delivered");
    const { version } = await row();
    await save(buyer, { status: "completed" }, version as number);
    const why = await refusal(() => save(buyer, { status: "completed" }, version as number));
    expect(why).toContain("just changed");
    expect(await ledger()).toHaveLength(3);
  });

  it("can't record the same money twice, or refund after a release, even by hand", async () => {
    await dealAt("completed");
    const insert = (kind: string) => () => db.query("insert into ledger (deal_id, kind, amount) values ($1, $2, 1)", [deal, kind]);
    expect(await refusal(insert("fee_earned"))).toContain("ledger_deal_id_kind_key");
    expect(await refusal(insert("refunded"))).toContain("paid_out_once");
  });

  it.each(["update ledger set amount = 1", "delete from ledger", "truncate ledger", "delete from events"])(
    "history is final: %s", async (sql) => {
      await dealAt("completed");
      expect(await refusal(() => db.exec(sql))).toContain("can never be changed");
    });

  it("keeps nothing when part of a move fails", async () => {
    await dealAt("delivered");
    await refusal(() => save(buyer, { status: "completed", events: [{ by: "nobody", text: "x" }] }));
    expect((await row()).status).toBe("delivered");
    expect(await ledger()).toEqual(["paid_in 101500"]);
  });
});

describe("stages", () => {
  const allowed = [
    "negotiating>awaiting_payment", "negotiating>cancelled", "awaiting_payment>in_progress",
    "awaiting_payment>cancelled", "in_progress>delivered", "in_progress>disputed",
    "delivered>completed", "delivered>disputed", "disputed>completed", "disputed>cancelled",
  ];
  it.each(Object.keys(routes))("only the listed moves leave %s", async (from) => {
    await dealAt(from);
    for (const to of Object.keys(routes).filter((s) => s !== from)) {
      const move = () => db.query("update deals set status = $1 where id = $2", [to, deal]);
      if (allowed.includes(`${from}>${to}`)) {
        await db.exec("savepoint move");
        await move();
        await db.exec("rollback to move");
      } else {
        expect(await refusal(move)).toContain("cannot go from");
      }
    }
  });

  it("locks the terms once both sides agree", async () => {
    await dealAt("awaiting_payment");
    expect(await refusal(() => save(buyer, { status: "in_progress", amount: 1_000 }))).toContain("locked");
  });

  it("never has two open offers", async () => {
    await dealAt("negotiating");
    const second = { ...openOffer, id: stranger };
    expect(await refusal(() => save(seller, { status: "negotiating", offers: [second] }))).toContain("one_open_offer");
  });
});

describe("people", () => {
  it("lets the second person join once", async () => {
    await create();
    await join(seller);
    expect(await row()).toMatchObject({ seller_id: seller, seller_name: "Sade O.", invite_hash: null });
    expect(await refusal(() => join(stranger))).toContain("no longer valid");
  });

  it("refuses the creator's own link, a wrong link and a cancelled deal", async () => {
    await create();
    expect(await refusal(() => join(buyer))).toContain("already in this deal");
    expect(await refusal(() => join(seller, "wrong"))).toContain("no longer valid");
    await steps.cancelled();
    expect(await refusal(() => join(seller))).toContain("no longer valid");
  });

  it("can't agree on terms before the second person joins", async () => {
    await create();
    expect(await refusal(() => save(buyer, { status: "awaiting_payment" }))).toContain("must join");
  });

  it("hides a deal from strangers", async () => {
    await dealAt("delivered");
    expect(await refusal(() => save(stranger, { status: "completed" }))).toContain("couldn't find");
  });

  it("only lets an admin decide a dispute, and never their own", async () => {
    await dealAt("disputed");
    expect(await refusal(() => decide(buyer, "refunded"))).toContain("Only an Alarina reviewer");
    expect(await refusal(() => decide(seller, "released"))).toContain("Only an Alarina reviewer");
    await db.query("insert into admins values ($1)", [seller]);
    expect(await refusal(() => decide(seller, "released"))).toContain("Only an Alarina reviewer");
  });

  it("doesn't let a dispute close without a decision, or with one that doesn't match", async () => {
    await dealAt("disputed");
    expect(await refusal(() => save(seller, { status: "completed" }))).toContain("Only an Alarina reviewer");
    expect(await refusal(() => save(buyer, { status: "cancelled" }))).toContain("Only an Alarina reviewer");
    const mismatch = { reason: "x", openedBy: "buyer", outcome: "refunded", messages: [] };
    expect(await refusal(() => save(admin, { status: "completed", dispute: mismatch }))).toContain("Only an Alarina reviewer");
  });

  it("doesn't let an admin do anything else to a deal", async () => {
    await dealAt("delivered");
    expect(await refusal(() => save(admin, { status: "completed" }))).toContain("Only an Alarina reviewer");
    expect(await refusal(() => decide(admin, "released"))).toContain("Only an Alarina reviewer");
  });
});

describe("access", () => {
  const tables = ["admins", "deals", "offers", "events", "disputes", "dispute_messages", "ledger"];
  const calls = [
    `select create_deal('${buyer}', 'h', '{}')`,
    `select join_deal('${stranger}', 'hash', 'x')`,
    `select save_deal('${deal}', 1, '${buyer}', '{}')`,
  ];

  it.each(["anon", "authenticated"])("the browser (%s) can't read a table or call a function", async (role) => {
    await dealAt("completed");
    await db.exec(`set local role ${role}`);
    for (const sql of [...tables.map((t) => `select * from ${t}`), ...calls]) {
      expect(await refusal(() => db.exec(sql))).toContain("permission denied");
    }
  });

  it("our server can read, and write only through the functions", async () => {
    await db.exec("set local role service_role");
    await dealAt("completed");
    expect(await ledger()).toHaveLength(3);
    for (const sql of [
      "update deals set status = 'completed'",
      `insert into ledger (deal_id, kind, amount) values ('${deal}', 'released', 1)`,
      `insert into admins values ('${stranger}')`,
    ]) {
      expect(await refusal(() => db.exec(sql))).toContain("permission denied");
    }
  });
});
