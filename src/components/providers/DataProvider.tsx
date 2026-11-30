"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { apiFetch, errorMessage } from "@/lib/client/api-client";
import { todayIso } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { AppSettings, Order, Product, SaleRecord } from "@/lib/types";

export interface AppData {
  settings: AppSettings;
  products: Product[];
  /** One entry per day (sum of that day's orders), newest first. */
  records: SaleRecord[];
  /** Individual orders on/after `ordersSince`. Older days: fetch with useDayOrders. */
  orders: Order[];
  ordersSince: string;
  warnings: string[];
}

interface DataContextValue {
  data: AppData | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  reload: () => Promise<void>;
  money: (n: number) => string;
  today: string;
}

const DataContext = createContext<DataContextValue | null>(null);

/** Loads settings, products and all daily records once; pages read from here and call reload() after saving. */
export function DataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inFlight = useRef<Promise<void> | null>(null);
  const started = useRef(false);

  /** Fetch fresh data. Calls made while a fetch is running share it (no request storms). */
  const reload = useCallback((): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    const run = async (): Promise<void> => {
      setRefreshing(true);
      try {
        setData(await apiFetch<AppData>("/api/data"));
        setError(null);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    };
    inFlight.current = run().finally(() => {
      inFlight.current = null;
    });
    return inFlight.current;
  }, []);

  // Load exactly once when the app opens (guards against React dev double-mount).
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void reload();
  }, [reload]);

  const value = useMemo<DataContextValue>(() => {
    const s = data?.settings;
    return {
      data,
      loading,
      refreshing,
      error,
      reload,
      money: (n: number) => formatMoney(n, s?.currencyStyle, s?.currency),
      today: todayIso(s?.timezone),
    };
  }, [data, loading, refreshing, error, reload]);

  return <DataContext value={value}>{children}</DataContext>;
}

export function useAppData(): DataContextValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error("useAppData must be used inside <DataProvider>");
  return ctx;
}
