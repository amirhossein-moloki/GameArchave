"use client";

import {
  CreditCard,
  Database,
  Gamepad2,
  Inbox,
  LayoutDashboard,
  Settings,
  Store,
} from "lucide-react";
import type { ReactNode } from "react";
import { PanelShell, type NavItem } from "@/components/panel/panel-shell";

const NAV_ITEMS: NavItem[] = [
  {
    href: "/admin",
    label: "داشبورد مرکزی",
    icon: <LayoutDashboard className="h-4 w-4" />,
    exact: true,
  },
  {
    href: "/admin/games",
    label: "آرشیو مرجع بازی‌ها",
    icon: <Gamepad2 className="h-4 w-4" />,
  },
  {
    href: "/admin/taxonomies",
    label: "اطلاعات پایه",
    icon: <Database className="h-4 w-4" />,
  },
  {
    href: "/admin/stores",
    label: "فروشگاه‌ها و تمدید",
    icon: <Store className="h-4 w-4" />,
  },
  {
    href: "/admin/plans",
    label: "پلن‌های اشتراک",
    icon: <CreditCard className="h-4 w-4" />,
    superAdminOnly: true,
  },
  {
    href: "/admin/requests",
    label: "کارتابل درخواست‌ها",
    icon: <Inbox className="h-4 w-4" />,
  },
  {
    href: "/admin/settings",
    label: "مدیران و تنظیمات",
    icon: <Settings className="h-4 w-4" />,
  },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <PanelShell
      title="مدیریت پلتفرم گیم‌لند"
      subtitle="پنل مدیر پلتفرم"
      allowedRoles={["super_admin", "admin"]}
      navItems={NAV_ITEMS}
      topBadge={
        <span className="rounded bg-surface-container border border-outline-variant px-2.5 py-1 text-[11px] font-bold text-accent">
          کنترل مرکزی
        </span>
      }
    >
      {children}
    </PanelShell>
  );
}
