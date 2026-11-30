"use client";

import { useEffect, useState } from "react";
import { useAppData } from "@/components/providers/DataProvider";
import { apiFetch, errorMessage } from "@/lib/client/api-client";
import type { Order } from "@/lib/types";

/** One order by id: from loaded data when recent, otherwise fetched from the server. */
export function useOrder(id: string | undefined): { order: Order | null; loading: boolean; error: string | null } {
  const { data } = useAppData();
  const local = id ? (data?.orders.find((o) => o.id === id) ?? null) : null;
  const [remote, setRemote] = useState<{ id: string; order: Order | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!id || local || !data) return;
    let cancelled = false;
    apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(id)}`)
      .then((r) => !cancelled && setRemote({ id, order: r.order, error: null }))
      .catch((err) => !cancelled && setRemote({ id, order: null, error: errorMessage(err) }));
    return () => {
      cancelled = true;
    };
  }, [id, local, data]);

  if (!id) return { order: null, loading: false, error: null };
  if (local) return { order: local, loading: false, error: null };
  if (remote?.id !== id) return { order: null, loading: true, error: null };
  return { order: remote.order, loading: false, error: remote.error };
}
