import type { Metadata } from "next";
import { ReportsPage } from "@/components/features/reports/ReportsPage";

export const metadata: Metadata = { title: "Monthly Reports" };

export default function Page() {
  return <ReportsPage />;
}
