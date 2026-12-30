"use client";

import { useQuery } from "@tanstack/react-query";
import {
  CreditCard,
  Gamepad2,
  LayoutDashboard,
  Palette,
  Settings,
  Sparkles,
} from "lucide-react";
import type { ReactNode } from "react";
import { PanelShell, type NavItem } from "@/components/panel/panel-shell";
import { apiFetch } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import type { StoreDashboard } from "@/lib/types";

const NAV_ITEMS: NavItem[] = [
  {
    href: "/store/admin",
    label: "داشبورد فروشگاه",
    icon: <LayoutDashboard className="h-4 w-4" />,
    exact: true,
  },
  {
    href: "/store/admin/games",
    label: "مدیریت بازی‌ها",
    icon: <Gamepad2 className="h-4 w-4" />,
  },
  {
    href: "/store/admin/customization",
    label: "شخصی‌سازی ظاهر",
    icon: <Palette className="h-4 w-4" />,
  },
  {
    href: "/store/admin/billing",
    label: "صورت‌حساب و اشتراک",
    icon: <CreditCard className="h-4 w-4" />,
  },
  {
    href: "/store/admin/design-requests",
    label: "درخواست طراحی اختصاصی",
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    href: "/store/admin/settings",
    label: "تنظیمات و امنیت",
    icon: <Settings className="h-4 w-4" />,
  },
];

export default function StoreAdminLayout({ children }: { children: ReactNode }) {
  const { data: dash } = useQuery({
    queryKey: ["store-dashboard"],
    queryFn: () => apiFetch<StoreDashboard>("/api/store/dashboard", { csrf: "none" }),
    retry: 0,
  });

  const badge = dash ? (
    <span
      className={`rounded px-2.5 py-1 text-[11px] font-bold border ${
        dash.store.is_accessible
          ? "bg-primary-container/30 text-accent border-accent/40"
          : "bg-error-container/50 text-error border-error/40"
      }`}
    >
      {dash.store.is_accessible
        ? `اشتراک فعال • ${formatNumber(dash.store.remaining_days)} روز باقی‌مانده`
        : "اشتراک منقضی / غیرفعال (فقط‌خواندنی)"}
    </span>
  ) : null;

  return (
    <PanelShell
      title={dash?.store.name_fa ?? "پنل مدیریت فروشگاه"}
      subtitle="پنل صاحب فروشگاه"
      allowedRoles={["store_owner"]}
      navItems={NAV_ITEMS}
      topBadge={badge}
    >
      {dash && !dash.store.is_accessible ? (
        <div className="mb-6 rounded-md bg-error-container/40 border border-error/40 px-4 py-3 text-xs text-on-error-container leading-relaxed">
          اشتراک فروشگاه شما به پایان رسیده یا غیرفعال است. امکان مشاهده اطلاعات برقرار است اما تغییرات موقتاً غیرفعال شده‌اند.
        </div>
      ) : null}
      {children}
    </PanelShell>
  );
}
