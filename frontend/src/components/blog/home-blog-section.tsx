import { ArrowLeft, Newspaper } from "lucide-react";
import Link from "next/link";
import { ArticleCard } from "@/components/blog/article-card";
import { fetchBlogArticles } from "@/lib/blog-api";

export async function HomeBlogSection() {
  const data = await fetchBlogArticles({ page_size: 3 });
  if (data.results.length === 0) return null;

  return (
    <section className="max-w-[1360px] mx-auto px-4 sm:px-6 py-12 flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-outline-variant pb-4">
        <div className="flex flex-col gap-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-accent">
            <Newspaper className="h-4 w-4" />
            مجله گیم‌رک
          </span>
          <h2 className="font-display text-2xl sm:text-3xl text-on-surface">
            آخرین مقالات و راهنمای بازی
          </h2>
        </div>

        <Link
          href="/mag"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline"
        >
          مشاهده همه مقالات
          <ArrowLeft className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {data.results.map((article) => (
          <ArticleCard key={article.id} article={article} />
        ))}
      </div>
    </section>
  );
}
