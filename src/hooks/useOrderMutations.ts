"use client";

import { useCallback, useState } from "react";
import { apiFetch } from "@/lib/client/api-client";
import type { Order, OrderInput } from "@/lib/types";

/** Create / update / delete one order. Throws ApiClientError on failure (never reports false success). */
export function useOrderMutations() {
  const [pending, setPending] = useState(false);

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    setPending(true);
    try {
      return await fn();
    } finally {
      setPending(false);
    }
  }, []);

  /** `input.id` should be a fresh id per order form submission so retries can't duplicate the order. */
  const create = useCallback(
    (input: OrderInput) => run(async () => (await apiFetch<{ order: Order }>("/api/orders", { method: "POST", body: JSON.stringify(input) })).order),
    [run],
  );

  const update = useCallback(
    (id: string, input: OrderInput) =>
      run(async () => (await apiFetch<{ order: Order }>(`/api/orders/${id}`, { method: "PUT", body: JSON.stringify(input) })).order),
    [run],
  );

  const remove = useCallback(
    (id: string) =>
      run(async () => {
        await apiFetch(`/api/orders/${id}`, { method: "DELETE" });
      }),
    [run],
  );

  return { create, update, remove, pending };
}

export function newOrderId(): string {
  return `ORD-${crypto.randomUUID()}`;
}
