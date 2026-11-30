"use client";

import { Info } from "lucide-react";
import { DataGate } from "@/components/features/DataGate";
import { SalesForm } from "@/components/features/sales/SalesForm";
import { Card, PageHeader } from "@/components/ui/primitives";
import { useAppData } from "@/components/providers/DataProvider";
import { formatLongDate } from "@/lib/dates";

export function SalesEntryPage({ initialDate }: { initialDate?: string }) {
  const { money } = useAppData();
  const editing = !!initialDate;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={editing ? "Edit Daily Sales" : "Add Daily Sales"}
        subtitle={editing ? `Editing ${formatLongDate(initialDate)}` : "Enter how many soups you sold. Revenue is calculated automatically."}
      />
      <DataGate>
        {(data) => (
          <div className="space-y-4">
            <Card>
              <SalesForm key={initialDate ?? "new"} initialDate={initialDate} />
            </Card>
            <p className="flex items-start gap-2 px-1 text-xs text-broth-700">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              Current prices:{" "}
              {data.products
                .filter((p) => p.active)
                .map((p) => `${p.name} ${money(p.price)}`)
                .join(" · ")}
              . Editing a past day keeps the price saved on that day.
            </p>
          </div>
        )}
      </DataGate>
    </div>
  );
}
