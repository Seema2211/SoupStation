import { AppError } from "./errors";

const isProd = () => process.env.NODE_ENV === "production";

export type DataBackend = "google" | "memory";

/** "memory" is a local-dev/test-only in-memory spreadsheet. Production always uses Google Sheets. */
export function dataBackend(): DataBackend {
  if (process.env.DATA_BACKEND === "memory") {
    if (isProd()) {
      throw new AppError(500, "CONFIG_INVALID", "DATA_BACKEND=memory is not allowed in production. Remove it and configure Google Sheets.");
    }
    return "memory";
  }
  return "google";
}

export interface GoogleConfig {
  clientEmail: string;
  privateKey: string;
  spreadsheetId: string;
}

export function googleConfig(): GoogleConfig {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  // Vercel/.env files usually store the PEM with literal "\n" sequences.
  // Also tolerate surrounding quotes pasted into the Vercel dashboard.
  const privateKey = process.env.GOOGLE_PRIVATE_KEY?.trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\\n/g, "\n")
    .trim();
  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  const missing = [
    !clientEmail && "GOOGLE_SERVICE_ACCOUNT_EMAIL",
    !privateKey && "GOOGLE_PRIVATE_KEY",
    !spreadsheetId && "GOOGLE_SHEETS_SPREADSHEET_ID",
  ].filter(Boolean);
  if (missing.length) {
    throw new AppError(500, "CONFIG_MISSING", `Google Sheets is not configured. Missing environment variables: ${missing.join(", ")}`);
  }
  return { clientEmail: clientEmail!, privateKey: privateKey!, spreadsheetId: spreadsheetId! };
}
