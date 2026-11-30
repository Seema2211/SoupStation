"use client";

import type { ReactNode } from "react";
import { useAppData, type AppData } from "@/components/providers/DataProvider";
import { Alert, Button, Skeleton } from "@/components/ui/primitives";

/** Renders loading skeletons / a retryable error until the spreadsheet data is available. */
export function DataGate({ children }: { children: (data: AppData) => ReactNode }) {
  const { data, loading, error, reload, refreshing } = useAppData();

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-10 w-56" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
        <p className="sr-only">Loading sales data from Google Sheets…</p>
      </div>
    );
  }

  if (!data) {
    return (
      <Alert
        action={
          <Button variant="secondary" onClick={() => void reload()} loading={refreshing}>
            Retry
          </Button>
        }
      >
        <p className="font-semibold">Couldn’t load your sales data.</p>
        <p>{error}</p>
      </Alert>
    );
  }

  return (
    <>
      {error && (
        <div className="mb-4">
          <Alert
            tone="warning"
            action={
              <Button variant="secondary" onClick={() => void reload()} loading={refreshing}>
                Retry
              </Button>
            }
          >
            Showing the last loaded data. Refresh failed: {error}
          </Alert>
        </div>
      )}
      {data.warnings.length > 0 && (
        <div className="mb-4">
          <Alert tone="warning">
            <p className="font-semibold">Spreadsheet needs attention</p>
            <ul className="mt-1 list-disc pl-4">
              {data.warnings.slice(0, 5).map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </Alert>
        </div>
      )}
      {children(data)}
    </>
  );
}
