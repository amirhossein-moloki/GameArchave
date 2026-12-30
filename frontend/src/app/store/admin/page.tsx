"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Gamepad2,
  Layers,
  Lock,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { formatJalaliDate, formatNumber } from "@/lib/format";
import type { StoreDashboard } from "@/lib/types";

export default function StoreAdminDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["store-dashboard"],
    queryFn: () => apiFetch<StoreDashboard>("/api/store/dashboard", { csrf: "none" }),
  });

  if (isLoading || !data) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-16 rounded-md bg-surface-low animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-md bg-surface-low animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const { store, entitlements, total_published_games, enabled_games_count } = data;
  const featureRows = [
    { label: "آرشیو کامل بازی‌های PS4 و PS5", enabled: true },
    { label: "مدیریت موجودی با یک کلیک", enabled: true },
    { label: "شخصی‌سازی رنگ‌های برند", enabled: entitlements.allow_theme_colors },
    { label: "بارگذاری بنر اختصاصی", enabled: entitlements.allow_custom_banner },
    { label: "تنظیم چیدمان بخش‌های صفحه", enabled: entitlements.allow_section_layout },
    { label: "سفارش طراحی اختصاصی", enabled: entitlements.allow_custom_design_request },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header matching Stitch _11 */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
            وضعیت فروشگاه شما در یک نگاه
          </h1>
          <p className="mt-1.5 text-sm text-on-surface-variant">
            خلاصه وضعیت ویترین دیجیتال، اعتبار اشتراک و امکانات فعال پلن {store.name_fa}.
          </p>
        </div>

        <Link href="/store/admin/games">
          <Button>
            <SlidersHorizontal className="h-4 w-4" />
            مدیریت موجودی بازی‌ها
          </Button>
        </Link>
      </div>

      {/* 4 KPI Cards matching Stitch _11 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-md bg-surface-low border border-outline-variant p-5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>بازی‌های فعال در ویترین</span>
            <Gamepad2 className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-3 text-2xl font-extrabold text-on-surface">
            {formatNumber(enabled_games_count)} عنوان
          </p>
          <p className="mt-1 text-[11px] text-accent">
            از مجموع {formatNumber(total_published_games)} بازی منتشرشده
          </p>
        </div>

        <div className="rounded-md bg-surface-low border border-outline-variant p-5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>باقی‌مانده اشتراک</span>
            <Calendar className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-3 text-2xl font-extrabold text-accent">
            {formatNumber(store.remaining_days)} روز
          </p>
          <p className="mt-1 text-[11px] text-outline">
            تاریخ انقضا: {formatJalaliDate(store.subscription_expires_at)}
          </p>
        </div>

        <div className="rounded-md bg-surface-low border border-outline-variant p-5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>آرشیو مرجع پلتفرم</span>
            <Layers className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-3 text-2xl font-extrabold text-on-surface">
            {formatNumber(total_published_games)} عنوان
          </p>
          <p className="mt-1 text-[11px] text-outline">آماده فعال‌سازی در ویترین</p>
        </div>

        <div className="rounded-md bg-surface-low border border-outline-variant p-5">
          <div className="flex items-center justify-between text-xs text-on-surface-variant">
            <span>وضعیت اشتراک</span>
            <CheckCircle2
              className={`h-4 w-4 ${store.is_accessible ? "text-success" : "text-error"}`}
            />
          </div>
          <p className="mt-3 text-xl font-extrabold text-on-surface">
            {store.is_accessible ? "فعال و در دسترس" : "غیرفعال / منقضی"}
          </p>
          <p className="mt-1 text-[11px] text-outline">
            پلن: {store.plan?.name_fa ?? "تنظیم‌نشده"}
          </p>
        </div>
      </div>

      {/* 2-Column Info & Plan Entitlements matching Stitch _11 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-on-surface">
              مشخصات ثبت‌شده فروشگاه
            </h2>
            <Link
              href="/store/admin/customization"
              className="text-xs font-semibold text-accent hover:underline"
            >
              ویرایش ظاهر
            </Link>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-[11px] text-outline">نام ویترین</dt>
              <dd className="mt-1 font-bold text-on-surface">{store.name_fa}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-outline">شناسه آدرس (Slug)</dt>
              <dd dir="ltr" className="mt-1 font-mono text-xs text-accent text-right">
                /{store.slug}
              </dd>
            </div>
          </dl>

          <div className="pt-4 border-t border-outline-variant flex items-center justify-between gap-3">
            <span className="text-xs text-on-surface-variant">
              لینک مستقیم ویترین مشتریان
            </span>
            <Link href={`/${store.slug}`} target="_blank">
              <Button variant="secondary" size="sm">
                مشاهده ویترین
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-on-surface">
              امکانات فعال در {store.plan?.name_fa ?? "پلن فعلی"}
            </h2>
            <span className="rounded bg-primary-container px-2 py-0.5 text-[11px] font-bold text-white">
              {store.is_accessible ? "فعال" : "قفل"}
            </span>
          </div>

          <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {featureRows.map((item) => (
              <li
                key={item.label}
                className={`flex items-center gap-2 ${
                  item.enabled ? "text-on-surface" : "text-outline"
                }`}
              >
                {item.enabled ? (
                  <CheckCircle2 className="h-4 w-4 text-accent shrink-0" />
                ) : (
                  <Lock className="h-4 w-4 text-outline shrink-0" />
                )}
                <span>{item.label}</span>
              </li>
            ))}
          </ul>

          <div className="pt-4 border-t border-outline-variant flex items-center justify-between gap-3 text-xs">
            <span className="text-on-surface-variant">
              نیاز به امکانات بیشتر یا طراحی اختصاصی دارید؟
            </span>
            <Link
              href="/store/admin/billing"
              className="inline-flex items-center gap-1 font-bold text-accent hover:underline shrink-0"
            >
              وضعیت اشتراک
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
