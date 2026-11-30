import { isValidIsoDate } from "@/lib/dates";
import { apiRoute, json, readJson } from "@/lib/server/api";
import { getRepository } from "@/lib/server/data";
import { AppError } from "@/lib/server/errors";

type Ctx = { params: Promise<{ date: string }> };

async function dateParam(ctx: Ctx): Promise<string> {
  const { date } = await ctx.params;
  if (!isValidIsoDate(date)) throw new AppError(400, "VALIDATION", "Invalid date in URL. Use YYYY-MM-DD.");
  return date;
}

export const GET = apiRoute(async (_req: Request, ctx: Ctx) => {
  const date = await dateParam(ctx);
  const record = await getRepository().getSale(date);
  if (!record) throw new AppError(404, "NOT_FOUND", `No sales recorded for ${date}.`);
  return json({ record });
});

export const PUT = apiRoute(async (req: Request, ctx: Ctx) => {
  const date = await dateParam(ctx);
  const record = await getRepository().updateSale(date, await readJson(req));
  return json({ record });
});

export const DELETE = apiRoute(async (_req: Request, ctx: Ctx) => {
  const date = await dateParam(ctx);
  await getRepository().deleteSale(date);
  return json({ deleted: date });
});
