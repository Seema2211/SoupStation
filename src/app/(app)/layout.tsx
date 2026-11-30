import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataProvider } from "@/components/providers/DataProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <DataProvider>
        <AppShell>{children}</AppShell>
      </DataProvider>
    </ToastProvider>
  );
}
