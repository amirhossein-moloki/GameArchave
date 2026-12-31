import { Flame, Newspaper } from "lucide-react";
import Link from "next/link";
import { ArticleCard } from "@/components/blog/article-card";
import { BlogHeroSlider } from "@/components/blog/blog-hero-slider";
import { BlogSidebar } from "@/components/blog/blog-sidebar";
import {
  fetchBlogArticles,
  fetchBlogCategories,
  fetchBlogTags,
} from "@/lib/blog-api";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MagHomePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; sort?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);
  const sort = sp.sort === "popular" || sp.sort === "hot" ? sp.sort : "latest";

  const ordering = sort === "popular" ? "-views_count" : "-published_at";
  const isHot = sort === "hot" ? true : undefined;

  const [articlesData, heroData, popularData, categories, tags] =
    await Promise.all([
      fetchBlogArticles({ page, page_size: 12, ordering, is_hot: isHot }),
      fetchBlogArticles({ page_size: 5, is_hot: true }),
      fetchBlogArticles({ page_size: 4, ordering: "-views_count" }),
      fetchBlogCategories(),
      fetchBlogTags(),
    ]);

  const articles = articlesData.results;
  const sliderPool =
    heroData.results.length > 0 ? heroData.results : articles.slice(0, 3);

  return (
    <div className="flex flex-col gap-8">
      {/* Category Chips */}
      {categories.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Link
            href="/mag"
            className="shrink-0 rounded-full bg-primary-container px-3.5 py-1.5 text-xs font-bold text-white"
          >
            همه مقالات
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/mag/category/${encodeURIComponent(cat.slug)}`}
              className="shrink-0 rounded-full bg-surface-low border border-outline-variant px-3.5 py-1.5 text-xs font-semibold text-on-surface-variant hover:border-accent hover:text-accent transition-colors"
            >
              {cat.name}
            </Link>
          ))}
        </div>
      ) : null}

      {/* Sayra-style Full-Width Hero Slider */}
      {sliderPool.length > 0 ? (
        <BlogHeroSlider articles={sliderPool} />
      ) : (
        <section className="rounded-md bg-surface-low border border-outline-variant p-10 text-center flex flex-col items-center gap-3">
          <span className="h-14 w-14 rounded-full bg-surface-container border border-accent/40 flex items-center justify-center text-accent">
            <Newspaper className="h-7 w-7" />
          </span>
          <h1 className="font-display text-3xl text-on-surface">مجله گیم‌رک</h1>
          <p className="text-sm text-on-surface-variant max-w-md">
            هنوز مقاله‌ای منتشر نشده است. به محض انتشار اولین مقالات، این صفحه به‌صورت خودکار پر می‌شود.
          </p>
        </section>
      )}

      {/* Main Content + Sticky Sidebar (Sayra BlogListView + BlogSidebar) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* Toolbar with Sort Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-3.5">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-xl font-extrabold text-on-surface">
                {sort === "popular"
                  ? "پربازدیدترین مقالات"
                  : sort === "hot"
                    ? "مقالات داغ"
                    : "آخرین مقالات"}
              </h2>
              <span className="text-xs text-outline">
                {formatNumber(articlesData.count)} مقاله
              </span>
            </div>

            <div className="flex items-center gap-1 rounded bg-surface-low border border-outline-variant p-1 text-xs">
              <Link
                href="/mag"
                className={`px-3 py-1 rounded font-bold transition-colors ${
                  sort === "latest"
                    ? "bg-primary-container text-white"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                جدیدترین
              </Link>
              <Link
                href="/mag?sort=popular"
                className={`px-3 py-1 rounded font-bold transition-colors ${
                  sort === "popular"
                    ? "bg-primary-container text-white"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                پربازدید
              </Link>
              <Link
                href="/mag?sort=hot"
                className={`inline-flex items-center gap-1 px-3 py-1 rounded font-bold transition-colors ${
                  sort === "hot"
                    ? "bg-primary-container text-white"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                <Flame className="h-3 w-3" />
                داغ
              </Link>
            </div>
          </div>

          {articles.length === 0 ? (
            <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
              مقاله‌ای مطابق با این فیلتر یافت نشد.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {articles.map((article) => (
                <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          )}

          {/* Pagination */}
          {articlesData.previous || articlesData.next ? (
            <nav className="flex items-center justify-center gap-3 pt-2">
              {articlesData.previous ? (
                <Link
                  href={`/mag?page=${Math.max(1, page - 1)}${sort !== "latest" ? `&sort=${sort}` : ""}`}
                  className="h-9 px-4 rounded bg-surface-low border border-outline-variant text-xs font-bold text-on-surface flex items-center hover:border-accent"
                >
                  صفحه قبل
                </Link>
              ) : null}
              <span className="text-xs text-on-surface-variant">
                صفحه {formatNumber(page)}
              </span>
              {articlesData.next ? (
                <Link
                  href={`/mag?page=${page + 1}${sort !== "latest" ? `&sort=${sort}` : ""}`}
                  className="h-9 px-4 rounded bg-surface-low border border-outline-variant text-xs font-bold text-on-surface flex items-center hover:border-accent"
                >
                  صفحه بعد
                </Link>
              ) : null}
            </nav>
          ) : null}
        </div>

        <div className="lg:col-span-4">
          <BlogSidebar
            categories={categories}
            tags={tags}
            popular={popularData.results}
          />
        </div>
      </div>
    </div>
  );
}
