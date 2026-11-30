"use client";

import { useEffect, useState } from "react";
import { useAppData } from "@/components/providers/DataProvider";
import { ordersOn } from "@/lib/calc";
import { apiFetch, errorMessage } from "@/lib/client/api-client";
import type { Order } from "@/lib/types";

/**
 * Orders for one day. Recent days come from the already-loaded data (no extra request);
 * older days are fetched once from the server.
 */
export function useDayOrders(date: string | null): { orders: Order[]; loading: boolean; error: string | null } {
  const { data } = useAppData();
  const local = !!date && !!data && date >= data.ordersSince;
  const [remote, setRemote] = useState<{ date: string; orders: Order[]; error: string | null } | null>(null);

  useEffect(() => {
    if (!date || local) return;
    let cancelled = false;
    apiFetch<{ orders: Order[] }>(`/api/orders?date=${date}`)
      .then((r) => !cancelled && setRemote({ date, orders: r.orders, error: null }))
      .catch((err) => !cancelled && setRemote({ date, orders: [], error: errorMessage(err) }));
    return () => {
      cancelled = true;
    };
  }, [date, local, data]);

  if (!date || !data) return { orders: [], loading: false, error: null };
  if (local) return { orders: ordersOn(data.orders, date), loading: false, error: null };
  if (remote?.date !== date) return { orders: [], loading: true, error: null };
  return { orders: remote.orders, loading: false, error: remote.error };
}
