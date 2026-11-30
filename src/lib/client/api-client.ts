import type { ApiErrorBody } from "@/lib/types";

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/**
 * fetch() wrapper for the app's own API. Only resolves on a 2xx response,
 * so the UI can never report success for a failed save.
 */
export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    throw new ApiClientError(0, "OFFLINE", "Can't reach the server. Check your internet connection — nothing was saved.");
  }

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // non-JSON (e.g. platform error page)
  }

  if (!res.ok) {
    const err = (body as ApiErrorBody | null)?.error;
    throw new ApiClientError(res.status, err?.code ?? "HTTP_" + res.status, err?.message ?? `Request failed (${res.status}).`, err?.details);
  }
  return body as T;
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong.";
}
