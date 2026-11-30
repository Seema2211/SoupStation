import "server-only";
import { dataBackend, googleConfig } from "./env";
import { FakeSheetsClient } from "./fake-sheets";
import { SalesRepository } from "./repository";
import { GoogleSheetsClient } from "./sheets-client";

/**
 * One repository per server instance. Stored on globalThis so the dev server's
 * hot reload doesn't create a fresh (empty) in-memory sheet on every edit.
 */
const g = globalThis as unknown as { __soupRepo?: { key: string; repo: SalesRepository } };

export function getRepository(): SalesRepository {
  const backend = dataBackend();
  const key = backend === "memory" ? "memory" : `google:${googleConfig().spreadsheetId}`;
  if (g.__soupRepo?.key === key) return g.__soupRepo.repo;

  const client = backend === "memory" ? new FakeSheetsClient() : new GoogleSheetsClient(googleConfig());
  const repo = new SalesRepository(client);
  g.__soupRepo = { key, repo };
  return repo;
}
