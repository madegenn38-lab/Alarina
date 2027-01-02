import { readBody, respond, text } from "@/server/api";
import { joinDeal } from "@/server/deals";

/** Joins a deal with the code from an invite link. Joining doesn't accept the offer. */
export const POST = (request: Request) =>
  respond(request, async (me) => joinDeal(me, text((await readBody(request)).code)));
