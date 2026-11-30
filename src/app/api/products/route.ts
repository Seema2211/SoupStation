import { apiRoute, json, readJson } from "@/lib/server/api";
import { getRepository } from "@/lib/server/data";
import { AppError } from "@/lib/server/errors";
import { newProductSchema, productUpdateSchema } from "@/lib/validation";

/** Update prices / active flags. Affects NEW sales only — stored rows keep their own price. */
export const PUT = apiRoute(async (req: Request) => {
  const parsed = productUpdateSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new AppError(400, "VALIDATION", parsed.error.issues[0]?.message ?? "Invalid products");
  const products = await getRepository().updateProducts(parsed.data.products);
  return json({ products });
});

/** Add a new product (adds its Qty/Price/Revenue columns to the DailySales sheet). */
export const POST = apiRoute(async (req: Request) => {
  const parsed = newProductSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new AppError(400, "VALIDATION", parsed.error.issues[0]?.message ?? "Invalid product");
  const product = await getRepository().addProduct(parsed.data.name, parsed.data.price);
  return json({ product }, 201);
});
