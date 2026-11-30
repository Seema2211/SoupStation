import { apiRoute, json, readJson } from "@/lib/server/api";
import { getRepository } from "@/lib/server/data";

/** Create a day's sales. 409 DUPLICATE_DATE (with the existing record) if the date is taken. */
export const POST = apiRoute(async (req: Request) => {
  const body = await readJson(req);
  const record = await getRepository().createSale(body);
  return json({ record }, 201);
});
