import type { Metadata } from "next";
import { SalesEntryPage } from "@/components/features/sales/SalesEntryPage";
import { isValidIsoDate } from "@/lib/dates";
import { ORDER_ID_RE } from "@/lib/validation";

export const metadata: Metadata = { title: "Add Order" };

export default async function Page({ searchParams }: PageProps<"/sales/new">) {
  const { date, order } = await searchParams;
  const orderId = typeof order === "string" && ORDER_ID_RE.test(order) ? order : undefined;
  return <SalesEntryPage key={orderId ?? "new"} orderId={orderId} initialDate={isValidIsoDate(date) ? date : undefined} />;
}
