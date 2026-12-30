"use client";

import { ArrowLeft, Gamepad2, Search, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { formatNumber, mediaUrl } from "@/lib/format";
import type { StoreCompanySummary } from "@/lib/types";

interface CompaniesDirectoryProps {
  storeSlug: string;
  companies: StoreCompanySummary[];
}

export function CompaniesDirectory({
  storeSlug,
  companies,
}: CompaniesDirectoryProps) {
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return companies;
    return companies.filter(
      (c) =>
        c.name_fa.toLowerCase().includes(q) ||
        c.name_en.toLowerCase().includes(q) ||
        c.description_fa.toLowerCase().includes(q),
    );
  }, [companies, search]);

  const totalGames = companies.reduce((sum, c) => sum + c.game_count, 0);
  const featured = companies[0] ?? null;

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col gap-6 sm:gap-8">
      {/* Hero Banner — clean dark studio identity stage */}
      <section className="relative overflow-hidden rounded-md border border-outline-variant bg-gradient-to-l from-primary-container/25 via-surface-low to-surface-lowest min-h-[200px] sm:min-h-[220px] flex flex-col lg:flex-row lg:items-end justify-between gap-5 p-6 sm:p-8">

        <div className="relative z-10 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="rounded bg-primary-container px-2.5 py-0.5 text-[11px] font-bold text-white">
              آرشیو استودیوها و ناشران
            </span>
            <span className="text-xs text-on-surface-variant">
              {formatNumber(companies.length)} کمپانی فعال •{" "}
              {formatNumber(totalGames)} عنوان PS4 و PS5
            </span>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] text-white leading-tight">
            کمپانی‌ها و استودیوهای بازی‌سازی
          </h1>
          <p className="mt-2 text-xs sm:text-sm text-on-surface-variant leading-relaxed">
            برای مشاهده تمام بازی‌های هر استودیو در این فروشگاه، روی کمپانی دلخواه خود کلیک کنید تا وارد صفحه اختصاصی آن شوید.
          </p>
        </div>

        {featured ? (
          <Link
            href={`/${storeSlug}/companies/${featured.slug}`}
            className="relative z-10 shrink-0 self-start lg:self-end inline-flex items-center gap-2 rounded bg-[#0b0b0e]/85 border border-outline-variant hover:border-accent/60 px-3.5 py-2 text-xs font-semibold text-on-surface transition-colors"
          >
            <ShieldCheck className="h-4 w-4 text-accent" />
            <span>استودیوی برگزیده: {featured.name_fa}</span>
          </Link>
        ) : null}
      </section>

      {/* Search & Counter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-outline" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی نام استودیو یا ناشر..."
            className="h-10 w-full rounded bg-surface-low pr-10 pl-3 text-xs text-on-surface placeholder:text-outline border border-outline-variant focus:outline-none focus:border-accent"
          />
        </div>
        <span className="text-xs text-on-surface-variant">
          نمایش {formatNumber(filtered.length)} کمپانی
        </span>
      </div>

      {/* Responsive Grid: 1 col mobile (_69), 2 cols tablet (_70), 3 cols desktop (_68) */}
      {filtered.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-12 text-center text-sm text-on-surface-variant">
          کمپانی‌ای مطابق جستجوی شما پیدا نشد.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((company) => {
            const logo = mediaUrl(company.logo_path);
            const initials = (company.name_en || company.name_fa)
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0]?.toUpperCase() ?? "")
              .join("");

            return (
              <Link
                key={company.id}
                href={`/${storeSlug}/companies/${company.slug}`}
                className="group flex flex-col rounded-md overflow-hidden bg-surface-low border border-outline-variant hover:border-accent/60 transition-colors"
              >
                {/* Studio Logo Stage (company identity only, never game cover art) */}
                <div className="relative h-40 bg-gradient-to-br from-[#202024] via-[#18181c] to-[#101014] border-b border-outline-variant flex items-center justify-center p-6 overflow-hidden">
                  <span className="absolute top-3 left-3 rounded bg-primary-container px-2.5 py-1 text-[10px] font-bold text-white">
                    {formatNumber(company.game_count)} بازی موجود
                  </span>

                  {logo ? (
                    <img
                      src={logo}
                      alt={`${company.name_fa} logo`}
                      className="max-h-20 max-w-[72%] w-auto h-auto object-contain transition-transform duration-200 group-hover:scale-105 brightness-110"
                      loading="lazy"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center gap-1.5 text-center">
                      <span
                        dir="ltr"
                        className="inline-flex h-14 w-14 items-center justify-center rounded-md bg-surface-container border border-accent/35 font-display text-2xl text-accent"
                      >
                        {initials || <Gamepad2 className="h-6 w-6" />}
                      </span>
                      {company.name_en ? (
                        <span
                          dir="ltr"
                          className="text-xs font-bold text-on-surface-variant tracking-wide"
                        >
                          {company.name_en}
                        </span>
                      ) : null}
                    </div>
                  )}
                </div>

                <div className="flex flex-col flex-1 p-4 gap-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="text-base font-extrabold text-white truncate group-hover:text-accent transition-colors">
                      {company.name_fa}
                    </h2>
                    {company.name_en ? (
                      <span
                        dir="ltr"
                        className="text-[11px] font-semibold text-accent shrink-0"
                      >
                        {company.name_en}
                      </span>
                    ) : null}
                  </div>

                  <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-2 flex-1">
                    {company.description_fa ||
                      company.description_en ||
                      "مجموعه عناوین منتشرشده توسط این استودیو در کاتالوگ فروشگاه."}
                  </p>

                  <div className="pt-3 border-t border-outline-variant flex items-center justify-between text-xs">
                    <span className="text-outline">PlayStation</span>
                    <span className="inline-flex items-center gap-1 font-bold text-accent">
                      مشاهده بازی‌ها
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
