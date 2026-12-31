import { ArrowLeft, Clock, Flame, Newspaper } from "lucide-react";
import Link from "next/link";
import { ArticleCard } from "@/components/blog/article-card";
import {
  blogMediaUrl,
  fetchBlogArticles,
  fetchBlogCategories,
  formatReadingTime,
} from "@/lib/blog-api";
import { formatJalaliDate, formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function MagHomePage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? "1") || 1);

  const [articlesData, categories] = await Promise.all([
    fetchBlogArticles({ page, page_size: 12 }),
    fetchBlogCategories(),
  ]);

  const articles = articlesData.results;
  const heroArticle = page === 1 ? articles[0] ?? null : null;
  const sidePicks = page === 1 ? articles.slice(1, 3) : [];
  const gridArticles = page === 1 ? articles.slice(3) : articles;
  const heroCover = heroArticle ? blogMediaUrl(heroArticle.cover_image) : null;

  return (
    <div className="flex flex-col gap-10">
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

      {/* Editorial Hero */}
      {heroArticle ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Link
            href={`/mag/${encodeURIComponent(heroArticle.slug)}`}
            className="lg:col-span-8 group relative rounded-md overflow-hidden border border-outline-variant bg-surface-low min-h-[340px] sm:min-h-[420px] flex items-end"
          >
            {heroCover ? (
              <img
                src={heroCover}
                alt={heroArticle.cover_image?.alt_text || heroArticle.title}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            ) : (
              <div
                aria-hidden
                className="absolute inset-0 bg-gradient-to-l from-primary-container/35 via-surface-container to-surface-low"
              />
            )}
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-[#0b0b0e] via-[#0b0b0e]/55 to-transparent"
            />
            <div className="relative z-10 p-6 sm:p-8 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                {heroArticle.category ? (
                  <span className="rounded bg-accent px-2.5 py-0.5 text-[11px] font-extrabold text-on-primary">
                    {heroArticle.category}
                  </span>
                ) : null}
                {heroArticle.is_hot ? (
                  <span className="inline-flex items-center gap-1 rounded bg-error-container/90 px-2 py-0.5 text-[11px] font-bold text-on-error-container">
                    <Flame className="h-3 w-3" />
                    مقاله داغ
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1 text-[11px] text-white/80">
                  <Clock className="h-3 w-3" />
                  {formatReadingTime(heroArticle.reading_time_sec)}
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-4xl text-white leading-tight group-hover:text-accent transition-colors">
                {heroArticle.title}
              </h1>
              {heroArticle.excerpt || heroArticle.short_description ? (
                <p className="mt-2.5 text-sm text-white/80 line-clamp-2 leading-relaxed">
                  {heroArticle.excerpt || heroArticle.short_description}
                </p>
              ) : null}
            </div>
          </Link>

          <div className="lg:col-span-4 flex flex-col gap-4">
            {sidePicks.length > 0 ? (
              sidePicks.map((item) => {
                const img = blogMediaUrl(item.cover_image, "small") ?? blogMediaUrl(item.cover_image);
                return (
                  <Link
                    key={item.id}
                    href={`/mag/${encodeURIComponent(item.slug)}`}
                    className="group flex-1 flex flex-col rounded-md overflow-hidden bg-surface-low border border-outline-variant hover:border-accent/60 transition-colors"
                  >
                    <div className="relative h-32 bg-surface-lowest overflow-hidden">
                      {img ? (
                        <img
                          src={img}
                          alt={item.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : null}
                    </div>
                    <div className="p-4 flex flex-col gap-1.5 flex-1">
                      <span className="text-[11px] font-bold text-accent">
                        {item.category ?? "پیشنهاد تحریریه"}
                      </span>
                      <h2 className="text-sm font-extrabold text-on-surface line-clamp-2 group-hover:text-accent transition-colors">
                        {item.title}
                      </h2>
                      <span className="mt-auto text-[11px] text-outline">
                        {item.published_at_iso
                          ? formatJalaliDate(item.published_at_iso)
                          : formatReadingTime(item.reading_time_sec)}
                      </span>
                    </div>
                  </Link>
                );
              })
            ) : (
              <div className="flex-1 rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col justify-center gap-3">
                <h2 className="font-display text-2xl text-on-surface">
                  مجله تخصصی گیم‌رک
                </h2>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  بررسی عمیق بازی‌های PS4 و PS5، اخبار استودیوها و راهنمای انتخاب بازی برای گیمرها و فروشگاه‌های بازی.
                </p>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline mt-1"
                >
                  مشاهده پلتفرم گیم‌رک
                  <ArrowLeft className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </section>
      ) : (
        <section className="rounded-md bg-surface-low border border-outline-variant p-8 sm:p-12 text-center flex flex-col items-center gap-3">
          <span className="h-14 w-14 rounded-full bg-surface-container border border-accent/40 flex items-center justify-center text-accent">
            <Newspaper className="h-7 w-7" />
          </span>
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
            مجله گیم‌رک
          </h1>
          <p className="text-sm text-on-surface-variant max-w-lg leading-relaxed">
            هنوز مقاله‌ای منتشر نشده یا سرویس وبلاگ در حال راه‌اندازی است. به محض انتشار اولین مقالات در پنل مدیریت وبلاگ، این صفحه به‌صورت خودکار به‌روز می‌شود.
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/mag/series"
              className="h-9 px-4 rounded bg-surface-container border border-outline-variant text-xs font-bold text-on-surface flex items-center hover:border-accent"
            >
              مجموعه‌ها
            </Link>
            <Link
              href="/mag/podcasts"
              className="h-9 px-4 rounded bg-surface-container border border-outline-variant text-xs font-bold text-on-surface flex items-center hover:border-accent"
            >
              پادکست‌ها
            </Link>
            <Link
              href="/"
              className="h-9 px-4 rounded bg-primary-container text-xs font-bold text-white flex items-center hover:opacity-90"
            >
              بازگشت به گیم‌رک
            </Link>
          </div>
        </section>
      )}

      {/* Articles Grid */}
      {gridArticles.length > 0 ? (
        <section className="flex flex-col gap-5">
          <div className="flex items-center justify-between border-b border-outline-variant pb-3">
            <h2 className="text-xl font-extrabold text-on-surface">
              آخرین مقالات
            </h2>
            <span className="text-xs text-outline">
              {formatNumber(articlesData.count)} مقاله
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {gridArticles.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Pagination */}
      {articlesData.previous || articlesData.next ? (
        <nav className="flex items-center justify-center gap-3 pt-4">
          {articlesData.previous ? (
            <Link
              href={`/mag?page=${Math.max(1, page - 1)}`}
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
              href={`/mag?page=${page + 1}`}
              className="h-9 px-4 rounded bg-surface-low border border-outline-variant text-xs font-bold text-on-surface flex items-center hover:border-accent"
            >
              صفحه بعد
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
