import { ArrowRight, FolderOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArticleCard } from "@/components/blog/article-card";
import { fetchBlogArticles, fetchBlogCategories } from "@/lib/blog-api";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const decoded = decodeURIComponent(slug);
  const categories = await fetchBlogCategories();
  const cat = categories.find((c) => c.slug === decoded);
  return {
    title: cat ? `مقالات دسته ${cat.name}` : `دسته‌بندی ${decoded}`,
    description: cat?.description || `مشاهده تمام مقالات دسته‌بندی ${cat?.name ?? decoded} در مجله گیم‌رک.`,
  };
}

export default async function MagCategoryPage({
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

  const [categories, articlesData] = await Promise.all([
    fetchBlogCategories(),
    fetchBlogArticles({ category: decoded, page, page_size: 12 }),
  ]);

  const current = categories.find((c) => c.slug === decoded);

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-3 border-b border-outline-variant pb-5">
        <Link href="/mag" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline w-fit">
          <ArrowRight className="h-3.5 w-3.5" />
          بازگشت به مجله گیم‌رک
        </Link>
        <div className="flex items-center gap-2.5">
          <FolderOpen className="h-6 w-6 text-accent" />
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
            {current?.name ?? decoded}
          </h1>
          <span className="text-xs text-outline">
            ({formatNumber(articlesData.count)} مقاله)
          </span>
        </div>
        {current?.description ? (
          <p className="text-sm text-on-surface-variant max-w-2xl">
            {current.description}
          </p>
        ) : null}
      </div>

      {articlesData.results.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
          در این دسته‌بندی هنوز مقاله‌ای منتشر نشده است.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {articlesData.results.map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      )}

      {articlesData.previous || articlesData.next ? (
        <nav className="flex items-center justify-center gap-3 pt-2">
          {articlesData.previous ? (
            <Link
              href={`/mag/category/${encodeURIComponent(decoded)}?page=${Math.max(1, page - 1)}`}
              className="h-9 px-4 rounded bg-surface-low border border-outline-variant text-xs font-bold text-on-surface flex items-center hover:border-accent"
            >
              صفحه قبل
            </Link>
          ) : null}
          <span className="text-xs text-on-surface-variant">صفحه {formatNumber(page)}</span>
          {articlesData.next ? (
            <Link
              href={`/mag/category/${encodeURIComponent(decoded)}?page=${page + 1}`}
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
