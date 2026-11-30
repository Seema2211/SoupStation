import { apiRoute, json } from "@/lib/server/api";
import { getRepository } from "@/lib/server/data";

/** Everything the UI needs in one round trip: settings, products, all daily records. */
export const GET = apiRoute(async () => {
  const repo = getRepository();
  const [settings, products, sales] = await Promise.all([repo.getSettings(), repo.listProducts(), repo.listSales()]);
  return json({
    settings,
    products,
    records: sales.records,
    warnings: sales.warnings,
  });
});
