import { afterEach, describe, expect, it, vi } from "vitest";
import { dataBackend, googleConfig } from "@/lib/server/env";

afterEach(() => vi.unstubAllEnvs());

describe("environment", () => {
  it("memory storage is impossible in production", () => {
    vi.stubEnv("DATA_BACKEND", "memory");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => dataBackend()).toThrow(/not allowed in production/);
    vi.stubEnv("NODE_ENV", "development");
    expect(dataBackend()).toBe("memory");
  });

  it("parses the private key from .env or Vercel formats and reports missing vars by name only", () => {
    vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "sa@x.iam.gserviceaccount.com");
    vi.stubEnv("GOOGLE_SHEETS_SPREADSHEET_ID", "abc");
    vi.stubEnv("GOOGLE_PRIVATE_KEY", '"-----BEGIN PRIVATE KEY-----\\nAAA\\n-----END PRIVATE KEY-----\\n"');
    expect(googleConfig().privateKey).toBe("-----BEGIN PRIVATE KEY-----\nAAA\n-----END PRIVATE KEY-----");
    vi.stubEnv("GOOGLE_PRIVATE_KEY", "");
    expect(() => googleConfig()).toThrow(/Missing environment variables: GOOGLE_PRIVATE_KEY$/);
  });
});
