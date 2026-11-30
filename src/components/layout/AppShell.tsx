"use client";

import { BarChart3, FileText, History, LayoutDashboard, PlusCircle, RefreshCw, Settings, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useAppData } from "@/components/providers/DataProvider";
import { cx } from "@/components/ui/primitives";
import { SoupBowl } from "@/components/ui/SoupBowl";

interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
}

const NAV: NavItem[] = [
  { href: "/", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/sales/new", label: "Add Daily Sales", short: "Add", icon: PlusCircle },
  { href: "/history", label: "Sales History", short: "History", icon: History },
  { href: "/analytics", label: "Analytics", short: "Charts", icon: BarChart3 },
  { href: "/reports", label: "Monthly Reports", short: "Reports", icon: FileText },
  { href: "/settings", label: "Settings", short: "Settings", icon: Settings },
];

function isActive(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { data, refreshing, reload } = useAppData();
  const businessName = data?.settings.businessName ?? "SoupStation";

  return (
    <div className="min-h-dvh lg:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col bg-broth-900 text-cream-100 lg:flex">
        <Link href="/" className="flex items-center gap-3 px-5 pb-6 pt-6">
          <span className="rounded-xl bg-soup-500/15 p-1">
            <SoupBowl className="size-10" />
          </span>
          <span>
            <span className="block text-lg font-bold leading-tight">{businessName}</span>
            <span className="block text-xs text-cream-300/70">Daily sales tracker</span>
          </span>
        </Link>
        <nav aria-label="Main" className="flex-1 space-y-1 px-3">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cx(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                  active ? "bg-soup-500 text-white shadow-sm" : "text-cream-200/80 hover:bg-white/5 hover:text-white",
                )}
              >
                <item.icon className="size-5" aria-hidden />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-white/10 p-4 text-xs">
          <button type="button" onClick={() => void reload()} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-cream-200/80 hover:bg-white/5 hover:text-white">
            <RefreshCw className={cx("size-4", refreshing && "animate-spin")} aria-hidden /> Refresh data
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-cream-200 bg-cream-50/90 px-4 py-2 backdrop-blur lg:hidden">
        <Link href="/" className="flex items-center gap-2 font-bold text-broth-900">
          <SoupBowl className="size-9" />
          {businessName}
        </Link>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => void reload()} aria-label="Refresh data" className="rounded-lg p-2 text-broth-700 hover:bg-cream-200">
            <RefreshCw className={cx("size-5", refreshing && "animate-spin")} />
          </button>
          <Link href="/settings" aria-label="Settings" className="rounded-lg p-2 text-broth-700 hover:bg-cream-200">
            <Settings className="size-5" />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>

      {/* Mobile bottom navigation */}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-cream-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {NAV.slice(0, 5).map((item) => {
          const active = isActive(pathname, item.href);
          const primary = item.href === "/sales/new";
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cx("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium", active ? "text-soup-600" : "text-broth-700")}
            >
              <span className={cx("rounded-full p-1", primary && "bg-soup-500 text-white shadow-md", active && !primary && "bg-soup-50")}>
                <item.icon className="size-5" aria-hidden />
              </span>
              {item.short}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
