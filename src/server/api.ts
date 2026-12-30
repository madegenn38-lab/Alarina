import { ApiError } from "./api-error";
import { findUser } from "./db";

/** The person making the request, as Supabase knows them. */
export type Account = { id: string; name: string };

/** Checks who is asking, runs the request and turns every outcome into JSON. */
export async function respond(request: Request, run: (me: Account) => Promise<unknown>) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  try {
    return Response.json(await run(await whoIs(token)));
  } catch (error) {
    const { status, message } = explain(error);
    return Response.json({ error: message }, { status });
  }
}

async function whoIs(token: string | undefined): Promise<Account> {
  const user = token ? await findUser(token) : null;
  if (!user) throw new ApiError(401, "Your login has ended. Log in again.");
  const name = String(user.user_metadata.name ?? "").trim() || (user.email ?? "").split("@")[0];
  return { id: user.id, name: name.slice(0, 100) };
}

function explain(error: unknown) {
  if (error instanceof ApiError) return error;
  // Our database functions refuse with codes like PT409. Their messages are written for people.
  const { code, message } = error as { code?: unknown; message: string };
  const status = /^PT(4\d\d)$/.exec(String(code))?.[1];
  if (status) return { status: Number(status), message };
  console.error(error);
  return { status: 500, message: "Something went wrong on our side. Try again in a moment." };
}

/* ---------- reading what the browser sent, without trusting its shape ---------- */

export type Body = Record<string, unknown>;

export async function readBody(request: Request): Promise<Body> {
  const body: unknown = await request.json().catch(() => null);
  if (typeof body !== "object" || body === null) throw new ApiError(400, "Send the details as JSON.");
  return body as Body;
}

export const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
export const number = (value: unknown) => (typeof value === "number" ? value : NaN);
