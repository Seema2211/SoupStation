import "server-only";
import { NextResponse } from "next/server";
import type { ApiErrorBody } from "@/lib/types";
import { AppError, toAppError } from "./errors";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, { status, headers: NO_STORE });
}

export function errorResponse(err: unknown) {
  const e = toAppError(err);
  const body: ApiErrorBody = { error: { code: e.code, message: e.message, details: e.details } };
  return NextResponse.json(body, { status: e.status, headers: NO_STORE });
}

/** Wrap a route handler: run it and turn every failure into a clean JSON error. */
export function apiRoute<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>): (...args: Args) => Promise<Response> {
  return async (...args: Args) => {
    try {
      return await fn(...args);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new AppError(400, "BAD_JSON", "Request body must be valid JSON.");
  }
}
