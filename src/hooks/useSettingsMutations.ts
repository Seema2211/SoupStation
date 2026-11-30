"use client";

import { useCallback, useState } from "react";
import { apiFetch } from "@/lib/client/api-client";
import type { AppSettings, CurrencyStyle, Product } from "@/lib/types";

export interface HealthResult {
  ok: boolean;
  backend: "google" | "memory";
  latencyMs: number;
  spreadsheetUrl: string | null;
}

type Busy = "settings" | "products" | "add" | "health" | null;

export function useSettingsMutations() {
  const [busy, setBusy] = useState<Busy>(null);

  const wrap = useCallback(async <T,>(kind: Exclude<Busy, null>, fn: () => Promise<T>): Promise<T> => {
    setBusy(kind);
    try {
      return await fn();
    } finally {
      setBusy(null);
    }
  }, []);

  const saveSettings = useCallback(
    (input: { businessName: string; currencyStyle: CurrencyStyle; timezone: string }) =>
      wrap("settings", () => apiFetch<{ settings: AppSettings }>("/api/settings", { method: "PUT", body: JSON.stringify(input) })),
    [wrap],
  );

  const saveProducts = useCallback(
    (products: { id: string; price: number; active: boolean }[]) =>
      wrap("products", () => apiFetch<{ products: Product[] }>("/api/products", { method: "PUT", body: JSON.stringify({ products }) })),
    [wrap],
  );

  const addProduct = useCallback(
    (name: string, price: number) => wrap("add", () => apiFetch<{ product: Product }>("/api/products", { method: "POST", body: JSON.stringify({ name, price }) })),
    [wrap],
  );

  const checkHealth = useCallback(() => wrap("health", () => apiFetch<HealthResult>("/api/health")), [wrap]);

  return { saveSettings, saveProducts, addProduct, checkHealth, busy };
}
