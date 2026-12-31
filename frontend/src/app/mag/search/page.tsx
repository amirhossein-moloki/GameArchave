import { Search } from "lucide-react";
import type { Metadata } from "next";
import { ArticleCard } from "@/components/blog/article-card";
import { fetchBlogArticles } from "@/lib/blog-api";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "جست‌وجو در مقالات",
  robots: { index: false, follow: true },
};

export default async function MagSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const page = Math.max(1, Number(sp.page ?? "1") || 1);

  const data = query
    ? await fetchBlogArticles({ search: query, page, page_size: 12 })
    : { count: 0, next: null, previous: null, results: [] };

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-4 border-b border-outline-variant pb-5">
        <h1 className="font-display text-3xl text-on-surface">
          جست‌وجو در مجله گیم‌رک
        </h1>

        <form action="/mag/search" method="GET" className="flex gap-2.5 max-w-xl">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-outline absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="نام بازی، موضوع یا کلیدواژه..."
              className="h-11 w-full rounded bg-surface-lowest border border-outline-variant pr-9 pl-3 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-accent"
            />
          </div>
          <button
            type="submit"
            className="h-11 px-5 rounded bg-primary-container text-sm font-bold text-white hover:opacity-90 cursor-pointer shrink-0"
          >
            جست‌وجو
          </button>
        </form>

        {query ? (
          <p className="text-xs text-on-surface-variant">
            {formatNumber(data.count)} نتیجه برای «<strong className="text-on-surface">{query}</strong>»
          </p>
        ) : null}
      </div>

      {!query ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
          عبارت مورد نظرتان را در کادر بالا وارد کنید.
        </div>
      ) : data.results.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
          مقاله‌ای مطابق با «{query}» پیدا نشد.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {data.results.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      )}
    </div>
  );
}
