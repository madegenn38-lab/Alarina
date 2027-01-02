import type { Move } from "@/lib/deal-rules";
import { ApiError } from "@/server/api-error";
import { number, readBody, respond, text, type Body } from "@/server/api";
import { moveDeal } from "@/server/deals";

/** Accept, pay, deliver and so on. The browser says what it wants; the server works out who is asking. */
export const POST = (request: Request, ctx: RouteContext<"/api/deals/[id]/moves">) =>
  respond(request, async (me) => {
    const { id } = await ctx.params;
    const body = await readBody(request);
    return moveDeal(me, id, number(body.version), readMove(body));
  });

function readMove(body: Body): Move {
  switch (body.type) {
    case "accept":
    case "decline":
    case "cancel":
    case "pay":
    case "confirm":
    case "claim":
      return { type: body.type };
    case "counter":
      return {
        type: "counter",
        amount: number(body.amount),
        days: number(body.days),
        note: text(body.note),
      };
    case "deliver":
      return { type: "deliver", note: text(body.note) };
    case "dispute":
      return { type: "dispute", reason: text(body.reason), details: text(body.details) };
    case "message":
      return { type: "message", text: text(body.text) };
    case "resolve":
      if (body.outcome === "released" || body.outcome === "refunded") {
        return { type: "resolve", outcome: body.outcome };
      }
  }
  throw new ApiError(400, "We don't know that move.");
}
