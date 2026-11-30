/** Errors that are safe to show to the user. Never include secrets in messages. */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

const NETWORK_CODES = new Set(["ENOTFOUND", "ECONNRESET", "ETIMEDOUT", "ECONNREFUSED", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"]);

interface GoogleishError {
  status?: number;
  code?: number | string;
  response?: { status?: number };
  message?: string;
}

export function googleStatusOf(err: unknown): number | undefined {
  const e = err as GoogleishError;
  const s = e?.response?.status ?? e?.status ?? (typeof e?.code === "number" ? e.code : undefined);
  return typeof s === "number" ? s : undefined;
}

export function isNetworkError(err: unknown): boolean {
  const code = (err as GoogleishError)?.code;
  return typeof code === "string" && NETWORK_CODES.has(code);
}

/** Retry is only worth it for throttling, Google-side 5xx and network hiccups. */
export function isTransient(err: unknown): boolean {
  const s = googleStatusOf(err);
  return isNetworkError(err) || s === 429 || (s !== undefined && s >= 500);
}

/** Convert anything thrown into an AppError with a helpful, non-sensitive message. */
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  const status = googleStatusOf(err);
  if (isNetworkError(err)) {
    return new AppError(503, "GOOGLE_UNREACHABLE", "Could not reach Google Sheets. Check the internet connection and try again. Nothing was changed.");
  }
  switch (status) {
    case 400:
      return new AppError(502, "GOOGLE_BAD_REQUEST", "Google Sheets rejected the request. Check that the spreadsheet layout has not been changed manually.");
    case 401:
    case 403:
      return new AppError(502, "GOOGLE_PERMISSION", "The app does not have permission to use the spreadsheet. Make sure it is shared with the service account as Editor.");
    case 404:
      return new AppError(502, "GOOGLE_NOT_FOUND", "Spreadsheet not found. Check GOOGLE_SHEETS_SPREADSHEET_ID.");
    case 429:
      return new AppError(503, "GOOGLE_RATE_LIMIT", "Google Sheets is busy (rate limit). Please wait a minute and try again.");
  }
  if (status !== undefined && status >= 500) {
    return new AppError(503, "GOOGLE_UNAVAILABLE", "Google Sheets is temporarily unavailable. Please try again shortly.");
  }
  console.error("[SoupStation] Unexpected error:", err);
  return new AppError(500, "INTERNAL", "Something went wrong. Please try again.");
}
