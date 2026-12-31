import { Layers } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { fetchBlogArticles, fetchBlogSeries } from "@/lib/blog-api";
import { ArticleCard } from "@/components/blog/article-card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "مجموعه‌ها و سری مقالات",
  description: "مجموعه مقالات و راهنماهای چندقسمتی دنیای PlayStation در مجله گیم‌رک.",
};

export default async function MagSeriesPage({
  searchParams,
}: {
  searchParams: Promise<{ series?: string }>;
}) {
  const sp = await searchParams;
  const activeSeriesId = sp.series;

  const [seriesList, articlesData] = await Promise.all([
    fetchBlogSeries(),
    activeSeriesId
      ? fetchBlogArticles({ series: activeSeriesId, page_size: 24 })
      : Promise.resolve(null),
  ]);

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2 border-b border-outline-variant pb-5">
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface flex items-center gap-2.5">
          <Layers className="h-7 w-7 text-accent" />
          مجموعه‌ها و سری مقالات
        </h1>
        <p className="text-sm text-on-surface-variant">
          سری مقالات دنباله‌دار، بررسی‌های جامع و راهنماهای گام‌به‌گام.
        </p>
      </div>

      {seriesList.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
          هنوز مجموعه‌ای تعریف نشده است.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {seriesList.map((s) => {
            const active = String(s.id) === activeSeriesId;
            return (
              <Link
                key={s.id}
                href={`/mag/series?series=${s.id}`}
                className={`rounded-md border p-5 flex flex-col gap-2 transition-colors ${
                  active
                    ? "bg-surface-container border-accent"
                    : "bg-surface-low border-outline-variant hover:border-accent/60"
                }`}
              >
                <h2 className="text-base font-extrabold text-on-surface">
                  {s.title || s.name || `مجموعه #${s.id}`}
                </h2>
                {s.description ? (
                  <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-2">
                    {s.description}
                  </p>
                ) : null}
                <span className="mt-1 text-xs font-bold text-accent">
                  مشاهده قسمت‌ها
                </span>
              </Link>
            );
          })}
        </div>
      )}

      {articlesData ? (
        <section className="flex flex-col gap-4 pt-4">
          <h2 className="text-lg font-extrabold text-on-surface">مقالات این مجموعه</h2>
          {articlesData.results.length === 0 ? (
            <p className="text-xs text-on-surface-variant">مقاله‌ای در این مجموعه یافت نشد.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {articlesData.results.map((article) => (
                <ArticleCard key={article.id} article={article} />
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
