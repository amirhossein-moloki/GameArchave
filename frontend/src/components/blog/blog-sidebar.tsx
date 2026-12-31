import {
  Check,
  ChevronLeft,
  Clock,
  Flame,
  FolderOpen,
  Layers,
  Search,
  Sparkles,
  Tag,
  TrendingUp,
} from "lucide-react";
import Link from "next/link";
import { blogMediaUrl, formatReadingTime } from "@/lib/blog-api";
import type {
  BlogArticle,
  BlogCategory,
  BlogSeries,
  BlogTag,
} from "@/lib/blog-types";
import { formatNumber } from "@/lib/format";

interface BlogSidebarProps {
  categories: BlogCategory[];
  tags: BlogTag[];
  series: BlogSeries[];
  popular: BlogArticle[];
  activeSort: string;
  activeHot: boolean;
  activeCategory?: string;
}

const SORT_OPTIONS = [
  { key: "latest", label: "جدیدترین" },
  { key: "oldest", label: "قدیمی‌ترین" },
  { key: "popular", label: "پربازدیدترین" },
  { key: "shortest", label: "کوتاه‌ترین زمان" },
];

export function BlogSidebar({
  categories,
  tags,
  series,
  popular,
  activeSort,
  activeHot,
  activeCategory,
}: BlogSidebarProps) {
  const buildHref = (nextSort: string, nextHot: boolean) => {
    const qs = new URLSearchParams();
    if (nextSort && nextSort !== "latest") qs.set("sort", nextSort);
    if (nextHot) qs.set("hot", "1");
    const s = qs.toString();
    return s ? `/mag?${s}` : "/mag";
  };

  return (
    <aside className="flex flex-col gap-4 lg:sticky lg:top-20">
      {/* 1. Search, Filter & Sort (exact Sayra widget) */}
      <div className="rounded-xl bg-surface-low border border-outline-variant p-4 sm:p-5 flex flex-col gap-4">
        <div className="flex items-center gap-2.5">
          <span className="h-8 w-8 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
            <Search className="h-4 w-4" />
          </span>
          <h2 className="text-sm font-extrabold text-on-surface">
            جست‌وجو، فیلتر و مرتب‌سازی
          </h2>
        </div>

        <form action="/mag/search" method="GET" className="flex flex-col gap-2">
          <label htmlFor="sb-search" className="text-[11px] font-semibold text-on-surface-variant">
            جست‌وجو در مجله
          </label>
          <div className="relative">
            <Search className="h-4 w-4 text-outline absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="sb-search"
              type="search"
              name="q"
              placeholder="عنوان، موضوع یا کلیدواژه..."
              className="h-11 w-full rounded-lg bg-surface-lowest border border-outline-variant pr-9 pl-3 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:border-accent transition-colors"
            />
          </div>
        </form>

        <div className="flex flex-col gap-2">
          <span className="text-[11px] font-semibold text-on-surface-variant">
            مرتب‌سازی بر اساس
          </span>
          <div className="grid grid-cols-2 gap-2">
            {SORT_OPTIONS.map((opt) => {
              const active = activeSort === opt.key;
              return (
                <Link
                  key={opt.key}
                  href={buildHref(opt.key, activeHot)}
                  className={`h-9 rounded-lg border px-2.5 flex items-center justify-center text-[11px] font-bold transition-colors ${
                    active
                      ? "border-accent bg-accent/15 text-accent"
                      : "border-outline-variant bg-surface-lowest text-on-surface-variant hover:border-outline hover:text-on-surface"
                  }`}
                >
                  {opt.label}
                </Link>
              );
            })}
          </div>
        </div>

        <div className="border-t border-outline-variant pt-3 flex flex-col gap-2">
          <span className="text-[11px] font-semibold text-on-surface-variant">
            فیلتر سریع
          </span>
          <Link
            href={buildHref(activeSort, !activeHot)}
            className={`h-10 rounded-lg border px-3 flex items-center justify-between text-xs font-bold transition-colors ${
              activeHot
                ? "border-accent bg-accent/15 text-accent"
                : "border-outline-variant bg-surface-lowest text-on-surface-variant hover:border-accent/60 hover:text-on-surface"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Flame className="h-3.5 w-3.5" />
              فقط مقاله‌های داغ و برگزیده
            </span>
            {activeHot ? <Check className="h-3.5 w-3.5" /> : null}
          </Link>
        </div>
      </div>

      {/* 2. Categories */}
      <div className="rounded-xl bg-surface-low border border-outline-variant p-4 sm:p-5 flex flex-col gap-3">
        <div className="flex items-center gap-2.5">
          <span className="h-8 w-8 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
            <FolderOpen className="h-4 w-4" />
          </span>
          <h2 className="text-sm font-extrabold text-on-surface">دسته‌بندی‌ها</h2>
        </div>

        <div className="flex flex-col gap-1.5">
          <Link
            href="/mag"
            className={`h-10 rounded-lg border px-3 flex items-center justify-between text-xs font-bold transition-colors ${
              !activeCategory
                ? "border-accent bg-accent/15 text-accent"
                : "border-outline-variant bg-surface-lowest text-on-surface-variant hover:border-outline hover:text-on-surface"
            }`}
          >
            <span>همه دسته‌بندی‌ها</span>
            {!activeCategory ? <Check className="h-3.5 w-3.5" /> : null}
          </Link>
          {categories.map((cat) => {
            const active = activeCategory === cat.slug;
            return (
              <Link
                key={cat.id}
                href={`/mag/category/${encodeURIComponent(cat.slug)}`}
                className={`h-10 rounded-lg border px-3 flex items-center justify-between text-xs font-semibold transition-colors ${
                  active
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-outline-variant bg-surface-lowest text-on-surface-variant hover:border-accent/60 hover:text-on-surface"
                }`}
              >
                <span>{cat.name}</span>
                <ChevronLeft className="h-3.5 w-3.5 text-outline" />
              </Link>
            );
          })}
        </div>
      </div>

      {/* 3. Series (numbered rows like Sayra) */}
      {series.length > 0 ? (
        <div className="rounded-xl bg-surface-low border border-outline-variant p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
              <Layers className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-extrabold text-on-surface">
              سری‌های مقالات
            </h2>
          </div>

          <div className="flex flex-col gap-2">
            {series.slice(0, 5).map((s, idx) => (
              <Link
                key={s.id}
                href={`/mag/series?series=${s.id}`}
                className="flex items-center gap-3 rounded-lg border border-outline-variant bg-surface-lowest p-2.5 hover:border-accent/60 transition-colors"
              >
                <span className="h-7 w-7 rounded bg-accent/15 border border-accent/30 flex items-center justify-center text-xs font-extrabold text-accent shrink-0">
                  {formatNumber(idx + 1)}
                </span>
                <span className="text-xs font-bold text-on-surface line-clamp-1">
                  {s.title || s.name || `مجموعه #${s.id}`}
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {/* 4. Tags Cloud */}
      {tags.length > 0 ? (
        <div className="rounded-xl bg-surface-low border border-outline-variant p-4 sm:p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
              <Tag className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-extrabold text-on-surface">
              تگ‌ها و برچسب‌ها
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {tags.slice(0, 24).map((tag) => (
              <Link
                key={tag.id}
                href={`/mag/tag/${encodeURIComponent(tag.slug)}`}
                className="rounded-full bg-surface-lowest border border-outline-variant px-2.5 py-1 text-[11px] font-medium text-on-surface-variant hover:border-accent hover:text-accent transition-colors"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      {/* 5. Ranked Most Viewed */}
      {popular.length > 0 ? (
        <div className="rounded-xl bg-surface-low border border-outline-variant p-4 sm:p-5 flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-accent/15 border border-accent/30 flex items-center justify-center text-accent shrink-0">
              <TrendingUp className="h-4 w-4" />
            </span>
            <h2 className="text-sm font-extrabold text-on-surface">
              پربازدیدترین مطالب
            </h2>
          </div>

          <div className="flex flex-col gap-3">
            {popular.slice(0, 4).map((item, idx) => {
              const img =
                blogMediaUrl(item.cover_image, "small") ??
                blogMediaUrl(item.cover_image);
              return (
                <Link
                  key={item.id}
                  href={`/mag/${encodeURIComponent(item.slug)}`}
                  className="group flex items-start gap-3"
                >
                  <div className="relative h-16 w-16 rounded-lg overflow-hidden bg-surface-lowest border border-outline-variant shrink-0">
                    {img ? (
                      <img
                        src={img}
                        alt={item.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full bg-surface-container" />
                    )}
                    <span className="absolute top-1 right-1 h-5 w-5 rounded bg-accent text-on-primary text-[10px] font-extrabold flex items-center justify-center">
                      {formatNumber(idx + 1)}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <h3 className="text-xs font-bold text-on-surface leading-snug line-clamp-2 group-hover:text-accent transition-colors">
                      {item.title}
                    </h3>
                    <span className="inline-flex items-center gap-1.5 text-[10px] text-outline">
                      <Clock className="h-3 w-3" />
                      {formatReadingTime(item.reading_time_sec)} •{" "}
                      {formatNumber(item.views_count ?? 0)} بازدید
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* 6. Promo CTA Card */}
      <div className="rounded-xl bg-gradient-to-br from-primary-container/25 via-surface-low to-surface-lowest border border-accent/40 p-5 flex flex-col gap-3">
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-accent/15 border border-accent/40 px-2.5 py-0.5 text-[10px] font-bold text-accent">
          <Sparkles className="h-3 w-3" />
          ویژه فروشگاه‌های بازی
        </span>
        <h3 className="text-sm font-extrabold text-on-surface leading-snug">
          ویترین آنلاین فروشگاه خود را با گیم‌رک بسازید
        </h3>
        <p className="text-xs text-on-surface-variant leading-relaxed">
          کاتالوگ کامل بازی‌های PS4 و PS5 با کاور واقعی، جست‌وجوی سریع و لیست نصب اختصاصی.
        </p>
        <Link
          href="/request"
          className="mt-1 inline-flex items-center justify-center h-10 rounded-lg bg-primary-container text-xs font-extrabold text-white hover:opacity-90 transition-opacity"
        >
          درخواست راه‌اندازی ویترین
        </Link>
      </div>
    </aside>
  );
}
