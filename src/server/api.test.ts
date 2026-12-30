import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET as openRoute } from "@/app/api/deals/[id]/route";
import { POST as moveRoute } from "@/app/api/deals/[id]/moves/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/deals/route";
import { POST as joinRoute } from "@/app/api/invites/route";
import type { MyDeal } from "./deals";

/*
 * Sends real requests to the real routes, with the real SQL behind them.
 * Only db.ts is replaced: it talks to a Postgres in memory instead of Supabase.
 */

const people = {
  bola: "00000000-0000-4000-8000-00000000000a",
  sade: "00000000-0000-4000-8000-00000000000b",
  stranger: "00000000-0000-4000-8000-00000000000c",
  admin: "00000000-0000-4000-8000-00000000000d",
};
type Person = keyof typeof people;

const pg = vi.hoisted(() => ({ db: null as unknown as PGlite }));

vi.mock("./db", () => {
  // The same shape Supabase returns: a deal with its offers, events and dispute inside it.
  const load = async (where: string, value: string) => {
    const { rows } = await pg.db.query<{ deal: unknown }>(
      `select to_jsonb(d) || jsonb_build_object(
         'offers', (select coalesce(jsonb_agg(o order by o.at), '[]') from offers o where o.deal_id = d.id),
         'events', (select coalesce(jsonb_agg(e order by e.id), '[]') from events e where e.deal_id = d.id),
         'disputes', (select to_jsonb(c) || jsonb_build_object('dispute_messages',
            (select coalesce(jsonb_agg(m order by m.id), '[]') from dispute_messages m where m.deal_id = d.id))
          from disputes c where c.deal_id = d.id)) as deal
       from deals d where ${where} order by created_at desc`,
      [value],
    );
    return rows.map((r) => r.deal);
  };
  return {
    // In these tests a person's name is their login token.
    findUser: async (token: string) =>
      token in people
        ? { id: people[token as Person], email: `${token}@example.com`, user_metadata: { name: token } }
        : null,
    loadDeals: (id: string) => load("$1 in (buyer_id, seller_id)", id),
    loadDeal: async (id: string) => (await load("id = $1", id))[0],
    isAdmin: async (id: string) =>
      (await pg.db.query("select 1 from admins where user_id = $1", [id])).rows.length > 0,
    call: async (name: string, args: Record<string, unknown>) => {
      const names = Object.keys(args).map((key, i) => `${key} => $${i + 1}`);
      const { rows } = await pg.db.query<{ result: unknown }>(
        `select ${name}(${names}) as result`, Object.values(args));
      return rows[0].result;
    },
  };
});

beforeAll(async () => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "test-only");
  pg.db = new PGlite();
  await pg.db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key);
    insert into auth.users values ${Object.values(people).map((id) => `('${id}')`)};
  `);
  await pg.db.exec(readFileSync("supabase/migrations/0001_deals.sql", "utf8"));
  await pg.db.exec(`insert into admins values ('${people.admin}'); set role service_role`);
}, 30_000);

afterEach(() => {
  vi.useRealTimers();
});

/* ---------- a tiny browser ---------- */

type Answer = { status: number; body: MyDeal & { error?: string } };

const ask = (as: string | null, body?: unknown) =>
  new Request("http://test", {
    method: body === undefined ? "GET" : "POST",
    headers: as === null ? {} : { authorization: `Bearer ${as}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const answer = async (response: Response): Promise<Answer> => ({
  status: response.status,
  body: await response.json(),
});
const at = (id: string) => ({ params: Promise.resolve({ id }) });

const input = {
  role: "buyer", title: "Website redesign", description: "Five pages",
  counterpartyName: "Sade", amount: 100_000, days: 7, note: "",
};
const create = async (change: object = {}, as: string | null = "bola") =>
  answer(await createRoute(ask(as, { ...input, ...change })));
const open = async (as: string, id: string) => answer(await openRoute(ask(as), at(id)));
const join = async (as: string, code: unknown) => answer(await joinRoute(ask(as, { code })));
const list = async (as: string) => (await (await listRoute(ask(as))).json()) as MyDeal[];

/** Makes a move the way the screen does: with the version that person last saw. */
async function move(as: string, id: string, change: object, version?: number) {
  version ??= (await open(as, id)).body.version;
  return answer(await moveRoute(ask(as, { version, ...change }), at(id)));
}

/** A deal that both people have joined, after some moves that must all work. */
async function dealAfter(...moves: [Person, object][]) {
  const { id, inviteCode } = (await create()).body;
  expect((await join("sade", inviteCode)).status).toBe(200);
  for (const [as, change] of moves) {
    expect(await move(as, id, change)).toMatchObject({ status: 200 });
  }
  return id;
}
const agreed: [Person, object] = ["sade", { type: "accept" }];
const paid: [Person, object] = ["bola", { type: "pay" }];
const delivered: [Person, object] = ["sade", { type: "deliver", note: "Sent" }];
const disputed: [Person, object] = ["bola", { type: "dispute", reason: "Not delivered", details: "" }];

async function ledger(id: string) {
  const { rows } = await pg.db.query<{ kind: string; amount: number }>(
    "select kind, amount from ledger where deal_id = $1 order by id", [id]);
  return rows.map((r) => `${r.kind} ${r.amount}`);
}

/* ---------- tests ---------- */

describe("a whole deal", () => {
  it("goes from the invite to the payout, and each person sees their own side", async () => {
    const id = await dealAfter(
      ["sade", { type: "counter", amount: 120_000, days: 5, note: "More pages" }],
      ["bola", { type: "accept" }],
      paid,
      delivered,
      ["bola", { type: "confirm" }],
    );
    expect(await ledger(id)).toEqual(["paid_in 121800", "released 120000", "fee_earned 1800"]);

    const mine = (await open("bola", id)).body;
    expect(mine).toMatchObject({
      role: "buyer", status: "completed", amount: 120_000, fee: 1_800, days: 5,
      buyerName: "bola", sellerName: "sade", deliveryNote: "Sent",
    });
    expect(mine.offers.map((o) => `${o.by} ${o.status}`)).toEqual(["buyer countered", "seller accepted"]);
    expect(mine.events.at(-1)?.text).toBe("Released ₦120,000 to sade (simulated).");
    expect((await open("sade", id)).body.role).toBe("seller");
  });

  it("refunds everything after a dispute, and only an admin can decide it", async () => {
    const id = await dealAfter(agreed, paid, disputed, ["sade", { type: "message", text: "I sent it" }]);
    const refund = { type: "resolve", outcome: "refunded" };
    expect((await move("bola", id, refund)).status).toBe(422);
    expect((await move("sade", id, refund)).status).toBe(422);
    expect((await move("stranger", id, refund, 1)).status).toBe(404);
    expect(await ledger(id)).toEqual(["paid_in 101500"]);

    expect((await open("admin", id)).body.role).toBe("admin");
    expect((await move("admin", id, { type: "message", text: "Hello" })).status).toBe(422);
    const { body } = await move("admin", id, refund);
    expect(body).toMatchObject({ status: "cancelled", dispute: { outcome: "refunded" } });
    expect(body.dispute?.messages.map((m) => m.by)).toEqual(["buyer", "alarina", "seller", "alarina"]);
    expect(await ledger(id)).toEqual(["paid_in 101500", "refunded 101500"]);
  });

  it("lets the seller claim the money 3 days after delivery, by our clock", async () => {
    const id = await dealAfter(agreed, paid, delivered);
    const claim = { type: "claim", at: "2099-01-01T00:00:00Z", deliveredAt: "2000-01-01T00:00:00Z" };
    expect((await move("sade", id, claim)).status).toBe(422);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 3 * 24 * 60 * 60 * 1000 + 1000 });
    expect((await move("bola", id, claim)).status).toBe(422);
    expect(await move("sade", id, claim)).toMatchObject({ status: 200, body: { status: "completed" } });
  });
});

describe("double clicks", () => {
  const cases: [string, [Person, object][], Person, object, number][] = [
    ["pays once", [agreed], "bola", { type: "pay" }, 1],
    ["releases once", [agreed, paid, delivered], "bola", { type: "confirm" }, 3],
  ];
  it.each(cases)("%s when two clicks arrive one after the other", async (_, moves, as, change, rows) => {
    const id = await dealAfter(...moves);
    const { version } = (await open(as, id)).body;
    expect((await move(as, id, change, version)).status).toBe(200);
    expect((await move(as, id, change, version)).status).toBe(409);
    expect(await ledger(id)).toHaveLength(rows);
  });

  it.each(cases)("%s when two clicks arrive together", async (_, moves, as, change, rows) => {
    const id = await dealAfter(...moves);
    const { version } = (await open(as, id)).body;
    const both = await Promise.all([move(as, id, change, version), move(as, id, change, version)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await ledger(id)).toHaveLength(rows);
  });

  it("refuses a buyer who accepts an offer that changed while they were reading it", async () => {
    const id = await dealAfter(["sade", { type: "counter", amount: 110_000, days: 7, note: "" }]);
    const seen = (await open("sade", id)).body.version;
    await move("bola", id, { type: "counter", amount: 90_000, days: 7, note: "" });
    expect((await move("sade", id, { type: "accept" }, seen)).status).toBe(409);
  });
});

describe("never trusting the browser", () => {
  it.each([null, "", "nobody", "Bearer bola"])("refuses a request with the login token %j", async (token) => {
    expect((await create({}, token)).status).toBe(401);
    expect((await listRoute(ask(token))).status).toBe(401);
  });

  it("ignores a role, a status, an amount and a fee sent with a move", async () => {
    const id = await dealAfter(agreed);
    const lie = { as: "buyer", role: "buyer", status: "completed", amount: 1_000, fee: 1, by: "buyer" };
    expect((await move("sade", id, { type: "pay", ...lie })).status).toBe(422);
    const { body } = await move("bola", id, { type: "pay", ...lie });
    expect(body).toMatchObject({ status: "in_progress", amount: 100_000, fee: 1_500, role: "buyer" });
    expect(await ledger(id)).toEqual(["paid_in 101500"]);
  });

  it("names the creator from their account, and works out the fee itself", async () => {
    const { body } = await create({ myName: "Someone Else", buyerName: "Someone Else", fee: 1, status: "completed" });
    expect(body).toMatchObject({ buyerName: "bola", fee: 1_500, status: "negotiating", role: "buyer" });
  });

  it("hides a deal from strangers, and from admins until there is a dispute", async () => {
    const id = await dealAfter(agreed, paid);
    for (const person of ["stranger", "admin"]) {
      expect((await open(person, id)).status).toBe(404);
      expect((await move(person, id, { type: "confirm" }, 4)).status).toBe(404);
    }
    expect((await list("stranger")).length).toBe(0);
    expect((await list("sade")).some((d) => d.id === id)).toBe(true);
  });

  it("never sends account ids or the invite's hash to the browser", async () => {
    const id = await dealAfter(agreed, paid, disputed);
    const sent = JSON.stringify([(await open("bola", id)).body, await list("sade")]);
    for (const secret of [...Object.values(people), "_id", "hash"]) expect(sent).not.toContain(secret);
  });

  it.each<[string, object]>([
    ["no role", { role: "admin" }],
    ["an amount as text", { amount: "100000" }],
    ["a title that isn't text", { title: { a: 1 } }],
    ["a title that is too long", { title: "x".repeat(121) }],
    ["a note that is too long", { note: "x".repeat(1001) }],
    ["a delivery time the database can't store", { days: 3_000_000_000 }],
  ])("refuses a new deal with %s", async (_, change) => {
    expect([400, 422]).toContain((await create(change)).status);
  });

  it.each([{ type: "constructor" }, { type: "resolve", outcome: "mine" }, {}, null, "pay"])(
    "refuses a move it doesn't know: %j", async (body) => {
      const id = await dealAfter();
      const response = await moveRoute(ask("sade", body), at(id));
      expect(response.status).toBe(400);
    });

  it("refuses text that isn't JSON, and an id that isn't an id", async () => {
    const headers = { authorization: "Bearer bola" };
    const broken = new Request("http://test", { method: "POST", headers, body: "{" });
    expect((await createRoute(broken)).status).toBe(400);
    expect((await open("bola", "' or 1=1 --")).status).toBe(404);
  });

  it("keeps our own errors out of the answer", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const query = vi.spyOn(pg.db, "query").mockRejectedValue(new Error("password=hunter2"));
    const { status, body } = await answer(await listRoute(ask("bola")));
    query.mockRestore();
    expect(status).toBe(500);
    expect(body.error).not.toContain("hunter2");
    expect(log).toHaveBeenCalledOnce();
    log.mockRestore();
  });
});

describe("invites", () => {
  it("shows the link to the creator until someone uses it, and works once", async () => {
    const { id, inviteCode } = (await create()).body;
    expect((await open("bola", id)).body.inviteCode).toBe(inviteCode);
    expect((await join("bola", inviteCode)).status).toBe(409);
    expect(await join("sade", inviteCode)).toMatchObject({ status: 200, body: { id } });
    expect((await join("stranger", inviteCode)).status).toBe(404);
    expect((await open("bola", id)).body.inviteCode).toBeUndefined();
  });

  it.each(["", "wrong", null, 5])("refuses the code %j", async (code) => {
    expect((await join("sade", code)).status).toBe(404);
  });

  it("gives every deal a different code, which doesn't work after the deal is cancelled", async () => {
    const [one, two] = [(await create()).body, (await create()).body];
    expect(one.inviteCode).not.toBe(two.inviteCode);
    await move("bola", one.id, { type: "cancel" });
    expect((await open("bola", one.id)).body.inviteCode).toBeUndefined();
    expect((await join("sade", one.inviteCode)).status).toBe(404);
  });
});
