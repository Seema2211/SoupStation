import { apiRoute, json, readJson } from "@/lib/server/api";
import { getRepository } from "@/lib/server/data";
import { AppError } from "@/lib/server/errors";
import { ORDER_ID_RE } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

async function idParam(ctx: Ctx): Promise<string> {
  const { id } = await ctx.params;
  if (!ORDER_ID_RE.test(id)) throw new AppError(400, "VALIDATION", "Invalid order id.");
  return id;
}

export const GET = apiRoute(async (_req: Request, ctx: Ctx) => {
  const order = await getRepository().getOrder(await idParam(ctx));
  if (!order) throw new AppError(404, "NOT_FOUND", "Order not found.");
  return json({ order });
});

export const PUT = apiRoute(async (req: Request, ctx: Ctx) => {
  const id = await idParam(ctx);
  const order = await getRepository().updateOrder(id, await readJson(req));
  return json({ order });
});

export const DELETE = apiRoute(async (_req: Request, ctx: Ctx) => {
  const id = await idParam(ctx);
  await getRepository().deleteOrder(id);
  return json({ deleted: id });
});
