"use client";

import { Info, ReceiptText } from "lucide-react";
import { useRouter } from "next/navigation";
import { DataGate } from "@/components/features/DataGate";
import { DayOrdersList } from "@/components/features/sales/DayOrdersList";
import { OrderForm } from "@/components/features/sales/OrderForm";
import { useAppData } from "@/components/providers/DataProvider";
import { Alert, Card, CardTitle, PageHeader, Spinner } from "@/components/ui/primitives";
import { useOrder } from "@/hooks/useOrder";
import { formatLongDate } from "@/lib/dates";

function EditOrder({ id }: { id: string }) {
  const router = useRouter();
  const { order, loading, error } = useOrder(id);
  if (loading) return <Spinner label="Loading order…" />;
  if (!order) return <Alert>{error ?? "This order no longer exists. It may have been deleted."}</Alert>;
  return (
    <div className="space-y-4">
      <Card>
        <OrderForm key={order.id} editOrder={order} onDone={() => router.push("/history")} />
      </Card>
      <Card>
        <CardTitle icon={ReceiptText}>Other orders on {formatLongDate(order.date)}</CardTitle>
        <DayOrdersList date={order.date} />
      </Card>
    </div>
  );
}

export function SalesEntryPage({ initialDate, orderId }: { initialDate?: string; orderId?: string }) {
  const { money, today } = useAppData();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={orderId ? "Edit Order" : "Add Order"}
        subtitle={orderId ? "Change quantities, date or payment — or delete the order." : "Enter one customer order and how it was paid. Revenue is calculated automatically."}
      />
      <DataGate>
        {(data) =>
          orderId ? (
            <EditOrder id={orderId} />
          ) : (
            <div className="space-y-4">
              <Card>
                <OrderForm initialDate={initialDate} />
              </Card>
              <p className="flex items-start gap-2 px-1 text-xs text-broth-700">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                Current prices:{" "}
                {data.products
                  .filter((p) => p.active)
                  .map((p) => `${p.name} ${money(p.price)}`)
                  .join(" · ")}
                . Editing an older order keeps the price it was sold at.
              </p>
              <Card>
                <CardTitle icon={ReceiptText}>Orders on {formatLongDate(initialDate ?? today)}</CardTitle>
                <DayOrdersList date={initialDate ?? today} />
              </Card>
            </div>
          )
        }
      </DataGate>
    </div>
  );
}
