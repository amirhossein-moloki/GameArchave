import { Newspaper } from "lucide-react";
import Link from "next/link";
import { ArticleCard } from "@/components/blog/article-card";
import { BlogHeroSlider } from "@/components/blog/blog-hero-slider";
import { BlogSidebar } from "@/components/blog/blog-sidebar";
import {
  fetchBlogArticles,
  fetchBlogCategories,
  fetchBlogSeries,
  fetchBlogTags,
} from "@/lib/blog-api";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MagHomePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sort?: string; hot?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const sort =
    sp.sort === "oldest" || sp.sort === "popular" || sp.sort === "shortest"
      ? sp.sort
      : "latest";
  const activeHot = sp.hot === "1" || sp.hot === "true";

  const ordering =
    sort === "oldest"
      ? "published_at"
      : sort === "popular"
        ? "-views_count"
        : sort === "shortest"
          ? "id"
          : "-published_at";

  const [articlesData, heroData, popularData, categories, tags, series] =
    await Promise.all([
      fetchBlogArticles({
        page,
        page_size: 12,
        ordering,
        is_hot: activeHot ? true : undefined,
      }),
      fetchBlogArticles({ page_size: 5, is_hot: true }),
      fetchBlogArticles({ page_size: 4, ordering: "-views_count" }),
      fetchBlogCategories(),
      fetchBlogTags(),
      fetchBlogSeries(),
    ]);

  const articles = articlesData.results;
  const sliderPool =
    heroData.results.length > 0 ? heroData.results : articles.slice(0, 4);

  return (
    <div className="flex flex-col gap-8">
      {/* 1. Sayra-style "داغ‌ترین مطالب مجله" Peek Carousel */}
      {sliderPool.length > 0 ? (
        <BlogHeroSlider articles={sliderPool} />
      ) : (
        <section className="rounded-xl bg-surface-low border border-outline-variant p-10 text-center flex flex-col items-center gap-3">
          <span className="h-14 w-14 rounded-full bg-surface-container border border-accent/40 flex items-center justify-center text-accent">
            <Newspaper className="h-7 w-7" />
          </span>
          <h1 className="font-display text-3xl text-on-surface">مجله گیم‌رک</h1>
          <p className="text-sm text-on-surface-variant max-w-md">
            هنوز مقاله‌ای منتشر نشده است. به محض انتشار اولین مقالات، این صفحه به‌صورت خودکار پر می‌شود.
          </p>
        </section>
      )}

      {/* 2. Exact Sayra Two-Column Layout (Main right, Sidebar left) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <div className="lg:col-span-8 xl:col-span-9 flex flex-col gap-5">
          {/* Minimal Rounded Toolbar Bar */}
          <div className="rounded-xl bg-surface-low border border-outline-variant px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h1 className="text-base sm:text-lg font-extrabold text-on-surface">
                مقاله‌های مجله
              </h1>
              <span className="rounded-full bg-surface-container border border-outline-variant px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                {formatNumber(articlesData.count)} مقاله
              </span>
            </div>
            {activeHot ? (
              <Link
                href="/mag"
                className="text-[11px] font-bold text-accent hover:underline"
              >
                حذف فیلتر داغ ×
              </Link>
            ) : null}
          </div>

          {/* 3-Column Card Grid */}
          {articles.length === 0 ? (
            <div className="rounded-xl bg-surface-low border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
              مقاله‌ای مطابق با این فیلتر یافت نشد.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {articles.map((article) => (
                <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {articlesData.previous || articlesData.next ? (
            <div className="flex items-center justify-center gap-3 pt-2">
              {articlesData.previous ? (
                <Link
                  href={`/mag?page=${Math.max(1, page - 1)}${sort !== "latest" ? `&sort=${sort}` : ""}${activeHot ? "&hot=1" : ""}`}
                  className="h-11 px-6 rounded-lg bg-surface-container border border-outline-variant text-xs font-bold text-on-surface flex items-center hover:border-accent"
                >
                  صفحه قبل
                </Link>
              ) : null}
              {articlesData.next ? (
                <Link
                  href={`/mag?page=${page + 1}${sort !== "latest" ? `&sort=${sort}` : ""}${activeHot ? "&hot=1" : ""}`}
                  className="h-11 px-6 rounded-lg bg-surface-container border border-outline-variant text-xs font-bold text-on-surface flex items-center hover:border-accent"
                >
                  نمایش مقاله‌های بیشتر
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="lg:col-span-4 xl:col-span-3">
          <BlogSidebar
            categories={categories}
            tags={tags}
            series={series}
            popular={popularData.results}
            activeSort={sort}
            activeHot={activeHot}
          />
        </div>
      </div>
    </div>
  );
}
