import { Home, SearchX } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <header className="h-16 border-b border-outline-variant bg-surface-low px-4 sm:px-6 flex items-center justify-between">
        <Link href="/">
          <BrandLogo subtitle="ویترین آنلاین بازی‌های PS4 و PS5" compact />
        </Link>
        <Link href="/" className="text-xs font-semibold text-accent hover:underline">
          صفحه اصلی
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[460px] rounded-md bg-surface-low border border-outline-variant p-8 sm:p-10 text-center">
          <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-full bg-surface-container border border-outline-variant text-accent">
            <SearchX className="h-6 w-6" />
          </div>

          <p className="font-display text-5xl text-accent leading-none">۴۰۴</p>

          <h1 className="mt-3 text-xl sm:text-2xl font-extrabold text-on-surface">
            صفحه مورد نظر پیدا نشد
          </h1>

          <p className="mt-2.5 text-sm text-on-surface-variant leading-relaxed">
            آدرسی که وارد کرده‌اید اشتباه است یا این صفحه جابه‌جا شده است. می‌توانید به صفحه اصلی گیم‌لند برگردید.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/" className="w-full sm:w-auto">
              <Button size="lg" className="w-full">
                <Home className="h-4 w-4" />
                بازگشت به صفحه اصلی
              </Button>
            </Link>
            <Link href="/login" className="w-full sm:w-auto">
              <Button variant="secondary" size="lg" className="w-full">
                ورود به پنل
              </Button>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
