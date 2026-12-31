import {
  ArrowDown,
  BookmarkCheck,
  CheckCircle2,
  Gamepad2,
  Layers,
  QrCode,
  Rocket,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { HomeBlogSection } from "@/components/blog/home-blog-section";
import { PlansSection } from "@/components/landing/plans-section";
import { StoreRequestForm } from "@/components/landing/store-request-form";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { mediaUrl } from "@/lib/format";
import {
  brandOrganizationJsonLd,
  brandSoftwareAppJsonLd,
  brandWebSiteJsonLd,
} from "@/lib/seo";
import type { PaginatedGamesResponse, SubscriptionPlan } from "@/lib/types";

export const dynamic = "force-dynamic";

async function loadLandingData() {
  const [plans, sampleGames] = await Promise.all([
    apiFetch<SubscriptionPlan[]>("/api/plans", {
      csrf: "none",
      cache: "no-store",
    }).catch(() => [] as SubscriptionPlan[]),
    apiFetch<PaginatedGamesResponse>(
      "/api/stores/gamezone-tehran/games?per_page=4",
      { csrf: "none", cache: "no-store" },
    ).catch(() => null),
  ]);
  return { plans, sampleGames: sampleGames?.items ?? [] };
}

const FEATURES = [
  {
    icon: Layers,
    title: "آرشیو آماده و به‌روز PS4 و PS5",
    description:
      "کاورهای باکیفیت، تریلر گیم‌پلی، ژانر و توضیحات فارسی بازی‌ها از قبل آماده است. فقط کافیست بازی‌های موجود مغازه را فعال کنید.",
  },
  {
    icon: BookmarkCheck,
    title: "ساخت لیست علاقه‌مندی توسط مشتری",
    description:
      "مشتری پیش از مراجعه برای نصب دیتا یا انتخاب بازی، عناوین دلخواهش را لیست می‌کند تا زمان پاسخگویی پشت پیشخوان نصف شود.",
  },
  {
    icon: QrCode,
    title: "لینک اختصاصی و QR کد روی میز فروشگاه",
    description:
      "لینک ویترین را در بیوی اینستاگرام، کانال تلگرام یا به‌صورت QR کد روی میز فروشگاه قرار دهید تا مشتریان با گوشی خودتان مرور کنند.",
  },
  {
    icon: ShieldCheck,
    title: "بدون پیچیدگی درگاه پرداخت و فروش آنلاین",
    description:
      "سیستم به‌جای درگیر کردن شما با نماد اعتماد و پرداخت آنلاین، روی معرفی حرفه‌ای بازی، نمایش وضعیت موجودی و هدایت مشتری تمرکز دارد.",
  },
];

export default async function LandingPage() {
  const { plans, sampleGames } = await loadLandingData();
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      brandOrganizationJsonLd(),
      brandWebSiteJsonLd(),
      brandSoftwareAppJsonLd(),
    ],
  };

  return (
    <div className="min-h-screen bg-background text-on-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      {/* Header matching Stitch _4 */}
      <header className="sticky top-0 z-40 border-b border-outline-variant bg-surface-low">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-8">
            <Link href="/">
              <BrandLogo subtitle="ویترین‌ساز فروشگاه‌های بازی" compact />
            </Link>

            <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-on-surface-variant">
              <a href="#features" className="hover:text-on-surface transition-colors">
                مزایای ویترین
              </a>
              <a href="#plans" className="hover:text-on-surface transition-colors">
                مقایسه پلن‌ها
              </a>
              <a href="#request" className="hover:text-on-surface transition-colors">
                ثبت درخواست
              </a>
              <Link href="/mag" className="hover:text-accent transition-colors text-accent/90">
                مجله بازی
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link href="/login">
              <Button variant="secondary" size="sm" className="whitespace-nowrap">
                ورود به پنل
              </Button>
            </Link>
            <a href="#request">
              <Button size="sm" className="whitespace-nowrap">
                <Rocket className="h-3.5 w-3.5 hidden sm:inline" />
                راه‌اندازی فروشگاه
              </Button>
            </a>
          </div>
        </div>
      </header>

      {/* Hero Split matching Stitch _4 */}
      <section className="relative overflow-hidden border-b border-outline-variant">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 right-1/4 h-[380px] w-[620px] rounded-full bg-primary-container/20 blur-[130px]"
        />
        <div className="relative max-w-[1360px] mx-auto px-4 sm:px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Right: Copy */}
          <div className="lg:col-span-6">
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <span className="rounded bg-primary-container px-2.5 py-1 text-[11px] font-bold text-white">
                مخصوص فروشگاه‌های بازی و گیم‌نت‌ها
              </span>
              <span className="rounded bg-surface-container border border-outline-variant px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">
                آرشیو کامل PS4 و PS5
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[52px] leading-[1.2] text-on-surface">
              کاتالوگ آنلاین اختصاصی برای
              <br />
              فروشگاه بازی شما، آماده در چند دقیقه
            </h1>

            <p className="mt-5 text-sm sm:text-base text-on-surface-variant max-w-xl leading-relaxed">
              بدون نیاز به دانش فنی، درگاه پرداخت یا طراحی سایت، ویترین دیجیتال بازی‌های پلی‌استیشن ۴ و ۵ را با نام و لوگوی فروشگاه خودتان راه‌اندازی کنید. مشتریان پیش از مراجعه لیست انتخابی خود را به شما تحویل می‌دهند.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              <a href="#request" className="w-full sm:w-auto">
                <Button size="lg" className="w-full sm:w-auto whitespace-nowrap">
                  <Rocket className="h-4 w-4" />
                  درخواست راه‌اندازی فروشگاه
                </Button>
              </a>
              <a href="#plans" className="w-full sm:w-auto">
                <Button variant="secondary" size="lg" className="w-full sm:w-auto whitespace-nowrap">
                  مقایسه پلن‌های اشتراک
                  <ArrowDown className="h-4 w-4" />
                </Button>
              </a>
            </div>

            <div className="mt-10 pt-6 border-t border-outline-variant flex flex-wrap gap-8 sm:gap-12">
              <div>
                <p className="font-display text-2xl sm:text-3xl text-accent">+۱۲۰۰</p>
                <p className="text-[11px] text-on-surface-variant mt-0.5">
                  عنوان آماده PS4 و PS5
                </p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-3xl text-on-surface">۱۰ دقیقه</p>
                <p className="text-[11px] text-on-surface-variant mt-0.5">
                  زمان راه‌اندازی اولیه
                </p>
              </div>
              <div>
                <p className="font-display text-2xl sm:text-3xl text-on-surface">۰٪</p>
                <p className="text-[11px] text-on-surface-variant mt-0.5">
                  کارمزد و درگیر شدن با درگاه
                </p>
              </div>
            </div>
          </div>

          {/* Left: Live Storefront Preview Mockup matching Stitch _4 */}
          <div className="lg:col-span-6">
            <div className="rounded-md bg-surface-low border border-outline-variant overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-outline-variant bg-[#0b0b0e]">
                <div className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-accent" />
                  <span className="h-2.5 w-2.5 rounded-full bg-surface-highest" />
                  <span className="h-2.5 w-2.5 rounded-full bg-surface-highest" />
                </div>
                <span dir="ltr" className="text-[11px] text-on-surface-variant font-mono">
                  gamerack.ir/gamezone-tehran
                </span>
                <span className="rounded bg-primary-container/80 px-2 py-0.5 text-[10px] font-bold text-white">
                  پیش‌نمایش زنده
                </span>
              </div>

              <div className="p-4 flex flex-col gap-3">
                <Link
                  href="/gamezone-tehran"
                  className="relative overflow-hidden rounded bg-surface-container border border-outline-variant p-5 min-h-[120px] flex flex-col justify-end group"
                >
                  {sampleGames[0]?.ps5_cover_path ? (
                    <img
                      src={mediaUrl(sampleGames[0].ps5_cover_path) ?? undefined}
                      alt={sampleGames[0].title}
                      className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : null}
                  <div
                    aria-hidden
                    className="absolute inset-0 bg-gradient-to-l from-[#0b0b0e]/90 via-[#0b0b0e]/50 to-transparent"
                  />
                  <div className="relative z-10">
                    <span className="rounded bg-accent px-2 py-0.5 text-[10px] font-extrabold text-on-primary">
                      گیم‌زون تهران • PS5 / PS4
                    </span>
                    <p className="mt-1.5 font-display text-2xl text-white">
                      {sampleGames[0]?.title ?? "ویترین بازی‌های PS5"}
                    </p>
                  </div>
                </Link>

                <div className="grid grid-cols-4 gap-2.5">
                  {sampleGames.length > 0
                    ? sampleGames.slice(0, 4).map((g) => {
                        const cover = mediaUrl(g.ps5_cover_path ?? g.ps4_cover_path);
                        return (
                          <Link
                            key={g.id}
                            href={`/gamezone-tehran/games/${g.slug}`}
                            className="relative aspect-[2/3] rounded overflow-hidden bg-surface-lowest border border-outline-variant group"
                          >
                            {cover ? (
                              <img
                                src={cover}
                                alt={g.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-outline">
                                <Gamepad2 className="h-5 w-5" />
                              </div>
                            )}
                            <div
                              aria-hidden
                              className="absolute inset-0 bg-gradient-to-t from-[#0b0b0e] via-transparent to-transparent"
                            />
                            <span className="absolute bottom-1.5 right-1.5 left-1.5 text-[10px] font-bold text-white truncate">
                              {g.title}
                            </span>
                          </Link>
                        );
                      })
                    : [1, 2, 3, 4].map((n) => (
                        <div
                          key={n}
                          className="aspect-[2/3] rounded bg-surface-container border border-outline-variant"
                        />
                      ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2x2 Features Grid matching Stitch _4 */}
      <section id="features" className="max-w-[1360px] mx-auto px-4 sm:px-6 py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-on-surface">
              چرا فروشگاه‌های بازی و گیم‌نت‌ها ویترین آماده گیم‌رک را انتخاب می‌کنند؟
            </h2>
            <p className="mt-2 text-sm text-on-surface-variant">
              به‌جای ارسال لیست متنی در تلگرام، یک ویترین حرفه‌ای شبیه فروشگاه‌های جهانی در اختیار مشتری بگذارید.
            </p>
          </div>
          <span className="shrink-0 rounded bg-surface-container border border-outline-variant px-3 py-1 text-[11px] font-semibold text-on-surface-variant self-start sm:self-auto">
            طراحی‌شده برای بازار بازی ایران
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="flex items-start gap-4 rounded-md bg-surface-low border border-outline-variant p-6 hover:border-outline transition-colors"
            >
              <span className="shrink-0 inline-flex h-11 w-11 items-center justify-center rounded bg-surface-container border border-outline-variant text-accent">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-extrabold text-on-surface">{title}</h3>
                <p className="mt-1.5 text-sm text-on-surface-variant leading-relaxed">
                  {description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing Plans matching Stitch _4 */}
      <section
        id="plans"
        className="border-y border-outline-variant bg-[#0b0b0e]/60 py-16"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-on-surface">
                تعرفه اشتراک فروشگاه‌ها بر اساس مدت زمان
              </h2>
              <p className="mt-2 text-sm text-on-surface-variant">
                متناسب با نیاز فروشگاه و سطح شخصی‌سازی موردنظرتان انتخاب کنید.
              </p>
            </div>
          </div>

          <PlansSection initialPlans={plans} />
        </div>
      </section>

      {/* Split Onboarding Request Card matching Stitch _4 */}
      <section id="request" className="max-w-[1360px] mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-md bg-surface-low border border-outline-variant p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5">
            <span className="inline-block rounded bg-primary-container px-2.5 py-1 text-[11px] font-bold text-white mb-4">
              شروع بدون تعهد مالی
            </span>
            <h2 className="font-display text-3xl text-on-surface leading-snug">
              درخواست راه‌اندازی فروشگاه جدید
            </h2>
            <p className="mt-3 text-sm text-on-surface-variant leading-relaxed">
              مشخصات فروشگاه یا گیم‌نت خود را وارد کنید. تیم گیم‌رک ویترین اختصاصی شما را آماده کرده و لینک دسترسی پنل مدیریت را ارسال می‌کند.
            </p>

            <ul className="mt-6 flex flex-col gap-3 text-xs sm:text-sm text-on-surface-variant">
              <li className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 text-accent shrink-0" />
                راه‌اندازی سریع با نام و آدرس اختصاصی
              </li>
              <li className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-accent shrink-0" />
                آموزش کامل پنل و فعال‌سازی بازی‌ها
              </li>
              <li className="flex items-center gap-2.5">
                <RefreshCw className="h-4 w-4 text-accent shrink-0" />
                امکان ارتقا یا تغییر پلن در هر زمان
              </li>
            </ul>
          </div>

          <div className="lg:col-span-7">
            <StoreRequestForm />
          </div>
        </div>
      </section>

      {/* Latest Magazine Articles (SEO internal linking) */}
      <HomeBlogSection />

      {/* 3-Column Footer matching Stitch _4 */}
      <footer className="border-t border-outline-variant bg-surface-low">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-3 gap-8 text-xs">
          <div>
            <BrandLogo compact />
            <p className="mt-3 text-on-surface-variant leading-relaxed">
              پلتفرم گیم‌رک (GameRack) برای ساخت ویترین آنلاین بازی‌های پلی‌استیشن ۴ و ۵ در فروشگاه‌ها و گیم‌نت‌ها.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold text-on-surface">ارتباط با تیم فروش</h3>
            <p className="mt-2.5 text-on-surface-variant leading-relaxed">
              شنبه تا پنج‌شنبه: ۱۰:۰۰ الی ۱۹:۰۰
              <br />
              پاسخگویی سریع برای راه‌اندازی فروشگاه‌های جدید
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold text-on-surface">دسترسی سریع</h3>
            <div className="mt-2.5 flex flex-wrap gap-4 text-on-surface-variant">
              <a href="#features" className="hover:text-on-surface">مزایا</a>
              <a href="#plans" className="hover:text-on-surface">تعرفه پلن‌ها</a>
              <a href="#request" className="hover:text-on-surface">ثبت درخواست</a>
              <Link href="/mag" className="hover:text-accent">مجله بازی</Link>
              <Link href="/login" className="hover:text-accent">ورود به پنل</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
