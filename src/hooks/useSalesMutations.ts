"use client";

import { useCallback, useState } from "react";
import { ApiClientError, apiFetch } from "@/lib/client/api-client";
import type { SaleInput, SaleRecord } from "@/lib/types";

export type SaveOutcome =
  | { kind: "saved"; record: SaleRecord; mode: "created" | "updated" }
  | { kind: "duplicate"; existing: SaleRecord };

/** Create / update / delete one day's sales. Throws ApiClientError on failure. */
export function useSalesMutations() {
  const [pending, setPending] = useState(false);

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    setPending(true);
    try {
      return await fn();
    } finally {
      setPending(false);
    }
  }, []);

  /** Tries to create; if the date exists, returns { kind: "duplicate" } so the UI can ask to overwrite. */
  const create = useCallback(
    (input: SaleInput): Promise<SaveOutcome> =>
      run(async () => {
        try {
          const { record } = await apiFetch<{ record: SaleRecord }>("/api/sales", { method: "POST", body: JSON.stringify(input) });
          return { kind: "saved", record, mode: "created" } as const;
        } catch (err) {
          if (err instanceof ApiClientError && err.code === "DUPLICATE_DATE") {
            const existing = (err.details as { existing?: SaleRecord } | undefined)?.existing;
            if (existing) return { kind: "duplicate", existing } as const;
          }
          throw err;
        }
      }),
    [run],
  );

  const update = useCallback(
    (input: SaleInput): Promise<SaveOutcome> =>
      run(async () => {
        const { record } = await apiFetch<{ record: SaleRecord }>(`/api/sales/${input.date}`, { method: "PUT", body: JSON.stringify(input) });
        return { kind: "saved", record, mode: "updated" } as const;
      }),
    [run],
  );

  const remove = useCallback(
    (date: string): Promise<void> =>
      run(async () => {
        await apiFetch(`/api/sales/${date}`, { method: "DELETE" });
      }),
    [run],
  );

  return { create, update, remove, pending };
}
