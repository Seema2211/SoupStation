import type { Metadata } from "next";
import { HistoryPage } from "@/components/features/history/HistoryPage";

export const metadata: Metadata = { title: "Sales History" };

export default function Page() {
  return <HistoryPage />;
}
