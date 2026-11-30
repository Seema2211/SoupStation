import type { Metadata } from "next";
import { SalesEntryPage } from "@/components/features/sales/SalesEntryPage";
import { isValidIsoDate } from "@/lib/dates";

export const metadata: Metadata = { title: "Add Daily Sales" };

export default async function Page({ searchParams }: PageProps<"/sales/new">) {
  const { date } = await searchParams;
  return <SalesEntryPage initialDate={isValidIsoDate(date) ? date : undefined} />;
}
