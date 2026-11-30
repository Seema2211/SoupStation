import { todayIso } from "@/lib/dates";
import { apiRoute, json } from "@/lib/server/api";
import { getRepository } from "@/lib/server/data";

/** Orders of the last RECENT_DAYS days are sent in full; older days come as daily totals (keeps the payload small). */
const RECENT_DAYS = 62;

/** Everything the UI needs in one round trip: settings, products, daily totals, recent orders. */
export const GET = apiRoute(async () => {
  const repo = getRepository();
  const [settings, products, sales] = await Promise.all([repo.getSettings(), repo.listProducts(), repo.listSales()]);
  const since = todayIso(settings.timezone, new Date(Date.now() - RECENT_DAYS * 86400000));
  return json({
    settings,
    products,
    records: sales.records,
    orders: sales.orders.filter((o) => o.date >= since),
    ordersSince: since,
    warnings: sales.warnings,
  });
});
