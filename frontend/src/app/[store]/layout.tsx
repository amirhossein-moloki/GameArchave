import { Gamepad2 } from "lucide-react";
import Link from "next/link";
import { Suspense, type CSSProperties, type ReactNode } from "react";
import { StoreHeader } from "@/components/storefront/store-header";
import { StoreUnavailable } from "@/components/storefront/store-unavailable";
import { loadStoreInfo } from "@/lib/store-server";

export const dynamic = "force-dynamic";

export default async function StoreLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ store: string }>;
}) {
  const { store: storeSlug } = await params;
  const { data: storeInfo, status } = await loadStoreInfo(storeSlug);

  if (!storeInfo) {
    return <StoreUnavailable status={status} storeSlug={storeSlug} />;
  }

  const themeVars: CSSProperties = {};
  if (storeInfo.entitlements.allow_theme_colors) {
    if (storeInfo.customization.primary_color) {
      (themeVars as Record<string, string>)["--store-primary"] =
        storeInfo.customization.primary_color;
    }
    if (storeInfo.customization.accent_color) {
      (themeVars as Record<string, string>)["--store-accent"] =
        storeInfo.customization.accent_color;
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col bg-background text-on-background"
      style={themeVars}
    >
      <Suspense fallback={<div className="h-16 border-b border-outline-variant bg-surface-low" />}>
        <StoreHeader store={storeInfo} />
      </Suspense>

      <main className="flex-1">{children}</main>

      {/* 3-Column Editorial Footer matching Stitch _2, _3, _5 */}
      <footer className="border-t border-outline-variant bg-surface-low mt-14">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-xs">
          <div>
            <div className="inline-flex items-center gap-2 text-on-surface font-display text-lg">
              <Gamepad2 className="h-4.5 w-4.5 text-accent" />
              {storeInfo.name_fa}
            </div>
            <p className="mt-2.5 text-on-surface-variant leading-relaxed">
              مرجع معرفی تخصصی بازی‌های پلی‌استیشن ۴ و ۵. لیست بازی‌های دلخواه خود را بسازید و هنگام مراجعه به فروشگاه به ما نشان دهید.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold text-on-surface">
              ساعات پاسخگویی و مراجعه
            </h3>
            <p className="mt-2.5 text-on-surface-variant leading-relaxed">
              شنبه تا پنج‌شنبه: ۱۰:۰۰ الی ۲۱:۰۰
              <br />
              برای استعلام موجودی و نصب بازی با فروشگاه در ارتباط باشید.
            </p>
          </div>

          <div>
            <h3 className="text-sm font-bold text-on-surface">
              راهنمای لیست علاقه‌مندی
            </h3>
            <p className="mt-2.5 text-on-surface-variant leading-relaxed">
              این وب‌سایت سیستم فروش آنلاین ندارد؛ تنها برای انتخاب سریع‌تر و آماده‌سازی لیست بازی‌های شما پیش از مراجعه حضوری است.
            </p>
            <Link
              href="/"
              className="inline-block mt-2.5 text-accent font-semibold hover:underline"
            >
              قدرت‌گرفته از گیم‌لند
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
