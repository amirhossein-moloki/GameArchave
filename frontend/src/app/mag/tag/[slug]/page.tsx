import { ArrowRight, Tag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArticleCard } from "@/components/blog/article-card";
import { fetchBlogArticles, fetchBlogTags } from "@/lib/blog-api";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug);
  const tags = await fetchBlogTags();
  const tag = tags.find((t) => t.slug === decoded);
  return {
    title: `برچسب ${tag?.name ?? decoded}`,
    description: `تمام مقالات دارای برچسب ${tag?.name ?? decoded} در مجله گیم‌رک.`,
  };
}

export default async function MagTagPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const decoded = decodeURIComponent(slug);
  const page = Math.max(1, Number(sp.page ?? "1") || 1);

  const [tags, articlesData] = await Promise.all([
    fetchBlogTags(),
    fetchBlogArticles({ tags: decoded, page, page_size: 12 }),
  ]);

  const current = tags.find((t) => t.slug === decoded);

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3 border-b border-outline-variant pb-5">
        <Link href="/mag" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline w-fit">
          <ArrowRight className="h-3.5 w-3.5" />
          بازگشت به مجله گیم‌رک
        </Link>
        <div className="flex items-center gap-2.5">
          <Tag className="h-6 w-6 text-accent" />
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
            #{current?.name ?? decoded}
          </h1>
          <span className="text-xs text-outline">
            ({formatNumber(articlesData.count)} مقاله)
          </span>
        </div>
      </div>

      {articlesData.results.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
          مقاله‌ای با این برچسب پیدا نشد.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {articlesData.results.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      )}
    </div>
  );
}
