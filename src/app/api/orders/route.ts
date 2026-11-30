import { isValidIsoDate } from "@/lib/dates";
import { apiRoute, json, readJson } from "@/lib/server/api";
import { getRepository } from "@/lib/server/data";
import { AppError } from "@/lib/server/errors";

/** GET /api/orders?date=YYYY-MM-DD — all orders of one day (oldest first). */
export const GET = apiRoute(async (req: Request) => {
  const date = new URL(req.url).searchParams.get("date") ?? "";
  if (!isValidIsoDate(date)) throw new AppError(400, "VALIDATION", "Add ?date=YYYY-MM-DD");
  const { orders } = await getRepository().listSales();
  return json({ orders: orders.filter((o) => o.date === date).sort((a, b) => a.time.localeCompare(b.time)) });
});

/** POST /api/orders — add one order. Re-sending the same client id never creates a duplicate. */
export const POST = apiRoute(async (req: Request) => {
  const { order, created } = await getRepository().createOrder(await readJson(req));
  return json({ order }, created ? 201 : 200);
});
