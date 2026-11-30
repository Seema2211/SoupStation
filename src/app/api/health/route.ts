import { apiRoute, json } from "@/lib/server/api";
import { getRepository } from "@/lib/server/data";
import { dataBackend, googleConfig } from "@/lib/server/env";

/** Connectivity check used by the Settings page. */
export const GET = apiRoute(async () => {
  const started = Date.now();
  await getRepository().listProducts();
  const backend = dataBackend();
  return json({
    ok: true,
    backend,
    latencyMs: Date.now() - started,
    spreadsheetUrl: backend === "google" ? `https://docs.google.com/spreadsheets/d/${googleConfig().spreadsheetId}/edit` : null,
  });
});
