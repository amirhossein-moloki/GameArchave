import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";

export function BlogFooter() {
  return (
    <footer className="relative mt-20 overflow-hidden bg-surface-low border-t border-outline-variant">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 right-0 h-64 w-96 rounded-full bg-accent/10 blur-3xl"
      />

      <div className="relative max-w-[1360px] mx-auto px-4 sm:px-6 pt-12 pb-8 flex flex-col gap-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 flex flex-col gap-4">
            <BrandLogo subtitle="مجله و وبلاگ تخصصی بازی" compact />
            <p className="font-display text-3xl sm:text-5xl leading-[1.15] text-white">
              بازی بعدی،
              <br />
              <span className="text-accent">همین‌جاست.</span>
            </p>
            <Link
              href="/request"
              className="mt-1 inline-flex w-fit items-center gap-2 rounded-full bg-primary-container px-5 h-10 text-xs font-extrabold text-white hover:opacity-90 transition-opacity"
            >
              کشف دنیای گیم‌رک
              <ChevronLeft className="h-4 w-4" />
            </Link>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-6 text-xs">
            <div className="flex flex-col gap-2.5">
              <h3 className="font-extrabold text-on-surface text-sm">بخش‌های مجله</h3>
              <Link href="/mag" className="text-on-surface-variant hover:text-accent">
                آخرین مقالات
              </Link>
              <Link href="/mag/series" className="text-on-surface-variant hover:text-accent">
                سری‌های مقالات
              </Link>
              <Link href="/mag/podcasts" className="text-on-surface-variant hover:text-accent">
                پادکست‌های گیم‌رک
              </Link>
              <Link href="/mag/gallery" className="text-on-surface-variant hover:text-accent">
                گالری تصاویر
              </Link>
            </div>

            <div className="flex flex-col gap-2.5">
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
            </div>

            <div className="flex flex-col gap-2.5">
              <h3 className="font-extrabold text-on-surface text-sm">دسترسی سئو</h3>
              <a href="/sitemap.xml" className="text-on-surface-variant hover:text-accent">
                نقشه سایت (Sitemap)
              </a>
              <a href="/mag/feed.xml" className="text-on-surface-variant hover:text-accent">
                فید RSS مجله
              </a>
              <a href="/robots.txt" className="text-on-surface-variant hover:text-accent">
                فایل Robots
              </a>
            </div>
          </div>
        </div>

        {/* Giant display wordmark inspired by Sayra footer */}
        <div
          dir="ltr"
          aria-hidden
          className="select-none text-center font-black tracking-[-0.06em] leading-none text-[13vw] sm:text-[11vw] text-white/[0.06] py-2"
        >
          GAMERACK<span className="text-accent/70">.</span>
        </div>

        <div className="border-t border-outline-variant pt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-outline">
          <span dir="ltr">© 2026 GAMERACK</span>
          <span>تمامی حقوق برای گیم‌رک محفوظ است.</span>
        </div>
      </div>
    </footer>
  );
}
