import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";

export function BlogFooter() {
  return (
    <footer className="mt-16 bg-surface-low border-t border-outline-variant">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 sm:grid-cols-3 gap-8">
        <div className="flex flex-col gap-3">
          <BrandLogo subtitle="مجله و وبلاگ تخصصی بازی" compact />
          <p className="text-xs text-on-surface-variant leading-relaxed max-w-xs">
            مقالات، بررسی‌های تخصصی بازی‌های PlayStation، راهنمای خرید و اخبار روز دنیای گیم — همراه با پلتفرم کاتالوگ فروشگاه‌های بازی گیم‌رک.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 text-xs">
          <h3 className="font-extrabold text-on-surface text-sm">بخش‌های مجله</h3>
          <Link href="/mag" className="text-on-surface-variant hover:text-accent">
            آخرین مقالات
          </Link>
          <Link href="/mag/series" className="text-on-surface-variant hover:text-accent">
            مجموعه‌ها و سری‌ها
          </Link>
          <Link href="/mag/podcasts" className="text-on-surface-variant hover:text-accent">
            پادکست‌های گیم‌رک
          </Link>
          <Link href="/mag/gallery" className="text-on-surface-variant hover:text-accent">
            گالری تصاویر
          </Link>
        </div>

        <div className="flex flex-col gap-2.5 text-xs">
          <h3 className="font-extrabold text-on-surface text-sm">پلتفرم گیم‌رک</h3>
          <Link href="/" className="text-on-surface-variant hover:text-accent">
            صفحه اصلی گیم‌رک
          </Link>
          <Link href="/request" className="text-on-surface-variant hover:text-accent">
            راه‌اندازی ویترین فروشگاه
          </Link>
          <Link href="/login" className="text-on-surface-variant hover:text-accent">
            ورود / ثبت‌نام
          </Link>
          <a
            href="/sitemap.xml"
            className="text-on-surface-variant hover:text-accent"
          >
            نقشه سایت (Sitemap)
          </a>
          <a
            href="/mag/feed.xml"
            className="text-on-surface-variant hover:text-accent"
          >
            فید RSS مجله
          </a>
        </div>
      </div>

      <div className="border-t border-outline-variant py-4 text-center text-[11px] text-outline">
        © {new Intl.NumberFormat("fa-IR", { useGrouping: false }).format(1405)} مجله گیم‌رک (GameRack) — تمامی حقوق محفوظ است.
      </div>
    </footer>
  );
}
