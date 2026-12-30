import { respond } from "@/server/api";
import { openDeal } from "@/server/deals";

export const GET = (request: Request, ctx: RouteContext<"/api/deals/[id]">) =>
  respond(request, async (me) => openDeal(me, (await ctx.params).id));
