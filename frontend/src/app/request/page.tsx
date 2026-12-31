import { ArrowRight, CheckCircle2, RefreshCw, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StoreRequestForm } from "@/components/landing/store-request-form";
import { BrandLogo } from "@/components/ui/brand-logo";
import { BRAND } from "@/lib/seo";

export const metadata: Metadata = {
  title: "ثبت درخواست راه‌اندازی فروشگاه",
  description: `درخواست راه‌اندازی ویترین دیجیتال بازی‌های PS4 و PS5 برای فروشگاه یا گیم‌نت شما در پلتفرم ${BRAND.nameFa} (${BRAND.nameEn}).`,
  alternates: { canonical: "/request" },
};

export default function RequestStorePage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <header className="h-16 border-b border-outline-variant bg-surface-low">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-full flex items-center justify-between">
          <Link href="/">
            <BrandLogo subtitle="ویترین‌ساز فروشگاه‌های بازی" compact />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            بازگشت به صفحه اصلی
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-[1100px] w-full mx-auto px-4 sm:px-6 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5">
          <span className="inline-block rounded bg-primary-container px-2.5 py-1 text-[11px] font-bold text-white mb-4">
            شروع بدون تعهد مالی
          </span>
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface leading-snug">
            ثبت‌نام و راه‌اندازی فروشگاه جدید
          </h1>
          <p className="mt-3 text-sm text-on-surface-variant leading-relaxed">
            مشخصات فروشگاه یا گیم‌نت خود را وارد کنید تا ویترین اختصاصی شما با نام و آدرس مستقل آماده شود.
          </p>
          <ul className="mt-6 flex flex-col gap-3 text-xs sm:text-sm text-on-surface-variant">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-accent shrink-0" />
              راه‌اندازی سریع با آرشیو آماده PS4 و PS5
            </li>
            <li className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
              پنل مدیریت مستقل برای هر فروشگاه
            </li>
            <li className="flex items-center gap-2.5">
              <RefreshCw className="h-4 w-4 text-accent shrink-0" />
              امکان ارتقای پلن در هر زمان
            </li>
          </ul>
        </div>

        <div className="lg:col-span-7">
          <StoreRequestForm />
        </div>
      </main>
    </div>
  );
}
