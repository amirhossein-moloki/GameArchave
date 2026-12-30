"use client";

import { CloudOff, RotateCw } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";

export default function GlobalErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <header className="h-16 border-b border-outline-variant bg-surface-low px-4 sm:px-6 flex items-center justify-between">
        <Link href="/">
          <BrandLogo subtitle="ویترین آنلاین بازی‌های PS4 و PS5" compact />
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[460px] rounded-md bg-surface-low border border-outline-variant p-8 sm:p-10 text-center">
          <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-error-container/50 border border-error/40 text-error">
            <CloudOff className="h-6 w-6" />
          </div>

          <span className="inline-block rounded bg-surface-container border border-outline-variant px-2.5 py-1 text-[11px] font-bold text-on-surface-variant">
            خطای سرور • کد ۵۰۰
          </span>

          <h1 className="mt-4 text-xl sm:text-2xl font-extrabold text-on-surface">
            ارتباط با سرور موقتاً قطع شد
          </h1>

          <p className="mt-2.5 text-sm text-on-surface-variant leading-relaxed">
            در پردازش درخواست شما مشکلی پیش آمده است. تیم فنی گیم‌لند در حال بررسی است؛ لطفاً چند لحظه دیگر دوباره تلاش کنید.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button size="lg" onClick={() => reset()} className="w-full sm:w-auto">
              <RotateCw className="h-4 w-4" />
              تلاش مجدد
            </Button>
            <Link href="/" className="w-full sm:w-auto">
              <Button variant="secondary" size="lg" className="w-full">
                بازگشت به صفحه اصلی
              </Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
