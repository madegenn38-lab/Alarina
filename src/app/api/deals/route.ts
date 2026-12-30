import { ApiError } from "@/server/api-error";
import { number, readBody, respond, text } from "@/server/api";
import { listDeals, startDeal } from "@/server/deals";

export const GET = (request: Request) => respond(request, listDeals);

export const POST = (request: Request) =>
  respond(request, async (me) => {
    const body = await readBody(request);
    if (body.role !== "buyer" && body.role !== "seller") {
      throw new ApiError(400, "Say if you are the buyer or the seller.");
    }
    return startDeal(me, {
      role: body.role,
      title: text(body.title),
      description: text(body.description),
      counterpartyName: text(body.counterpartyName),
      amount: number(body.amount),
      days: number(body.days),
      note: text(body.note),
    });
  });
