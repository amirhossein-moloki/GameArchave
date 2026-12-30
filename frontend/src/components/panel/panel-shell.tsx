"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { KeyRound, LogOut, Menu, User, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { ChangePasswordModal } from "@/components/panel/change-password-modal";
import { BrandLogo } from "@/components/ui/brand-logo";
import { apiFetch, setAdminCsrfToken } from "@/lib/api";
import type { AdminSession } from "@/lib/types";

const SessionContext = createContext<AdminSession | null>(null);

export function usePanelSession(): AdminSession | null {
  return useContext(SessionContext);
}

export interface NavItem {
  href: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
  superAdminOnly?: boolean;
}

interface PanelShellProps {
  title: string;
  subtitle: string;
  allowedRoles: Array<"super_admin" | "admin" | "store_owner">;
  navItems: NavItem[];
  topBadge?: ReactNode;
  children: ReactNode;
}

export function PanelShell({
  title,
  subtitle,
  allowedRoles,
  navItems,
  topBadge,
  children,
}: PanelShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);

  const { data: session, isLoading, isError } = useQuery({
    queryKey: ["admin-me"],
    queryFn: async () => {
      const me = await apiFetch<AdminSession>("/api/admin/me", { csrf: "none" });
      setAdminCsrfToken(me.csrf_token);
      return me;
    },
    retry: 0,
    staleTime: 60_000,
  });

  const logoutMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/admin/logout", { method: "POST", csrf: "admin" }),
    onSettled: () => {
      setAdminCsrfToken(null);
      router.replace("/login");
    },
  });

  useEffect(() => {
    if (isError) {
      router.replace("/login");
    } else if (session && !allowedRoles.includes(session.role)) {
      router.replace(session.role === "store_owner" ? "/store/admin" : "/admin");
    }
  }, [isError, session, allowedRoles, router]);

  if (isLoading || !session || !allowedRoles.includes(session.role)) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-sm text-on-surface-variant">در حال بررسی نشست...</div>
      </div>
    );
  }

  const visibleNav = navItems.filter(
    (item) => !item.superAdminOnly || session.is_super_admin,
  );

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 flex items-center justify-between border-b border-outline-variant">
        <Link href={visibleNav[0]?.href ?? "/"} onClick={() => setMobileOpen(false)}>
          <BrandLogo subtitle={subtitle} compact />
        </Link>
        <button
          type="button"
          className="lg:hidden text-on-surface-variant hover:text-on-surface"
          onClick={() => setMobileOpen(false)}
          aria-label="بستن منو"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 flex flex-col gap-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-2.5 h-10 px-3 rounded text-xs font-semibold transition-colors ${
                active
                  ? "bg-accent text-on-primary"
                  : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-3 border-t border-outline-variant flex flex-col gap-2">
        <div className="flex items-center gap-2.5 px-2.5 py-2 rounded bg-surface-container border border-outline-variant">
          <span className="h-8 w-8 rounded-full bg-surface-high flex items-center justify-center text-accent shrink-0">
            <User className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-on-surface truncate">
              {session.username}
            </p>
            <p className="text-[10px] text-outline truncate">
              {session.role === "super_admin"
                ? "مدیر ارشد"
                : session.role === "admin"
                  ? "مدیر پلتفرم"
                  : "صاحب فروشگاه"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setPwOpen(true)}
          className="flex items-center justify-center gap-2 h-9 rounded border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-accent hover:border-accent/50 transition-colors cursor-pointer"
        >
          <KeyRound className="h-3.5 w-3.5" />
          تغییر رمز عبور
        </button>
        <button
          type="button"
          onClick={() => logoutMutation.mutate()}
          disabled={logoutMutation.isPending}
          className="flex items-center justify-center gap-2 h-9 rounded border border-outline-variant text-xs font-semibold text-on-surface-variant hover:text-error hover:border-error/50 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          خروج از حساب
        </button>
      </div>
    </div>
  );

  return (
    <SessionContext.Provider value={session}>
      <div className="min-h-screen bg-background text-on-background flex">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block w-60 shrink-0 border-l border-outline-variant bg-surface-low sticky top-0 h-screen">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-64 bg-surface-low border-l border-outline-variant h-full">
              {sidebarContent}
            </div>
            <button
              type="button"
              aria-label="بستن"
              className="flex-1 bg-black/60"
              onClick={() => setMobileOpen(false)}
            />
          </div>
        ) : null}

        {/* Main area */}
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-outline-variant bg-surface-low flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                className="lg:hidden text-on-surface-variant hover:text-on-surface"
                onClick={() => setMobileOpen(true)}
                aria-label="باز کردن منو"
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="text-xs font-semibold text-on-surface-variant truncate">
                {title}
              </span>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {topBadge}
              <div className="hidden sm:flex items-center gap-2 text-xs text-on-surface">
                <span className="h-7 w-7 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-accent">
                  <User className="h-3.5 w-3.5" />
                </span>
                <span className="font-semibold">{session.username}</span>
              </div>
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
            {children}
          </main>
        </div>
        <ChangePasswordModal open={pwOpen} onClose={() => setPwOpen(false)} />
      </div>
    </SessionContext.Provider>
  );
}
