import { apiRoute, json, readJson } from "@/lib/server/api";
import { getRepository } from "@/lib/server/data";
import { AppError } from "@/lib/server/errors";
import { settingsUpdateSchema } from "@/lib/validation";

export const PUT = apiRoute(async (req: Request) => {
  const parsed = settingsUpdateSchema.safeParse(await readJson(req));
  if (!parsed.success) throw new AppError(400, "VALIDATION", parsed.error.issues[0]?.message ?? "Invalid settings");
  const settings = await getRepository().updateSettings(parsed.data);
  return json({ settings });
});
