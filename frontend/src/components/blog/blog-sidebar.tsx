import { Eye, FolderOpen, Search, Sparkles, Tag, TrendingUp } from "lucide-react";
import Link from "next/link";
import { blogMediaUrl } from "@/lib/blog-api";
import type { BlogArticle, BlogCategory, BlogTag } from "@/lib/blog-types";
import { formatNumber } from "@/lib/format";

interface BlogSidebarProps {
  categories: BlogCategory[];
  tags: BlogTag[];
  popular: BlogArticle[];
}

export function BlogSidebar({ categories, tags, popular }: BlogSidebarProps) {
  return (
    <aside className="flex flex-col gap-5 lg:sticky lg:top-24">
      {/* Search Widget */}
      <div className="rounded-md bg-surface-low border border-outline-variant p-4 flex flex-col gap-3">
        <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-2">
          <Search className="h-4 w-4 text-accent" />
          جست‌وجوی سریع
        </h2>
        <form action="/mag/search" method="GET" className="flex gap-2">
          <input
            type="search"
            name="q"
            placeholder="نام بازی یا موضوع..."
            className="h-9 flex-1 min-w-0 rounded bg-surface-lowest border border-outline-variant px-3 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:border-accent"
          />
          <button
            type="submit"
            className="h-9 px-3 rounded bg-primary-container text-xs font-bold text-white hover:opacity-90 cursor-pointer shrink-0"
          >
            بگرد
          </button>
        </form>
      </div>

      {/* Popular Articles */}
      {popular.length > 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-4 flex flex-col gap-3.5">
          <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-accent" />
            پربازدیدترین مقالات
          </h2>
          <div className="flex flex-col gap-3">
            {popular.slice(0, 4).map((item) => {
              const img =
                blogMediaUrl(item.cover_image, "small") ??
                blogMediaUrl(item.cover_image);
              return (
                <Link
                  key={item.id}
                  href={`/mag/${encodeURIComponent(item.slug)}`}
                  className="group flex items-start gap-3"
                >
                  <div className="h-14 w-20 rounded overflow-hidden bg-surface-lowest border border-outline-variant shrink-0">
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
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    <h3 className="text-xs font-bold text-on-surface leading-snug line-clamp-2 group-hover:text-accent transition-colors">
                      {item.title}
                    </h3>
                    <span className="inline-flex items-center gap-1 text-[10px] text-outline">
                      <Eye className="h-3 w-3" />
                      {formatNumber(item.views_count ?? 0)} بازدید
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Categories */}
      {categories.length > 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-4 flex flex-col gap-3">
          <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-accent" />
            دسته‌بندی‌ها
          </h2>
          <ul className="flex flex-col gap-1.5 text-xs">
            {categories.map((cat) => (
              <li key={cat.id}>
                <Link
                  href={`/mag/category/${encodeURIComponent(cat.slug)}`}
                  className="flex items-center justify-between rounded px-2.5 py-2 text-on-surface-variant hover:bg-surface-container hover:text-accent transition-colors"
                >
                  <span>{cat.name}</span>
                  <span className="text-[10px] text-outline">←</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Tags Cloud */}
      {tags.length > 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-4 flex flex-col gap-3">
          <h2 className="text-sm font-extrabold text-on-surface flex items-center gap-2">
            <Tag className="h-4 w-4 text-accent" />
            برچسب‌های محبوب
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {tags.slice(0, 14).map((tag) => (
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

      {/* Promo CTA Banner (Sayra BlogPromoBanner style) */}
      <div className="rounded-md bg-gradient-to-br from-primary-container/25 via-surface-low to-surface-lowest border border-accent/40 p-5 flex flex-col gap-3">
        <span className="inline-flex w-fit items-center gap-1 rounded bg-accent/15 border border-accent/40 px-2 py-0.5 text-[10px] font-bold text-accent">
          <Sparkles className="h-3 w-3" />
          ویژه فروشگاه‌های بازی
        </span>
        <h3 className="text-sm font-extrabold text-on-surface leading-snug">
          ویترین آنلاین فروشگاه بازی خود را با گیم‌رک بسازید
        </h3>
        <p className="text-xs text-on-surface-variant leading-relaxed">
          کاتالوگ کامل بازی‌های PS4 و PS5 با کاور واقعی، جست‌وجوی سریع و لیست نصب اختصاصی برای مشتریان شما.
        </p>
        <Link
          href="/request"
          className="mt-1 inline-flex items-center justify-center h-9 rounded bg-primary-container text-xs font-extrabold text-white hover:opacity-90 transition-opacity"
        >
          درخواست راه‌اندازی ویترین
        </Link>
      </div>
    </aside>
  );
}
