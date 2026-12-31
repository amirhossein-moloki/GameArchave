import { Clock, Newspaper, Star } from "lucide-react";
import Link from "next/link";
import { blogMediaUrl, formatReadingTime } from "@/lib/blog-api";
import type { BlogArticle } from "@/lib/blog-types";
import { formatJalaliDate } from "@/lib/format";

interface ArticleCardProps {
  article: BlogArticle;
}

export function ArticleCard({ article }: ArticleCardProps) {
  const cover =
    blogMediaUrl(article.cover_image, "medium") ??
    blogMediaUrl(article.cover_image);
  const summary = article.excerpt || article.short_description || "";

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-outline-variant bg-surface-low transition-colors hover:border-accent/70">
      <Link
        href={`/mag/${encodeURIComponent(article.slug)}`}
        className="relative aspect-[5/3] shrink-0 overflow-hidden bg-surface-lowest block"
      >
        {cover ? (
          <img
            src={cover}
            alt={article.cover_image?.alt_text || article.title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-outline bg-gradient-to-br from-surface-container to-surface-lowest">
            <Newspaper className="h-9 w-9 opacity-45" />
          </div>
        )}

        <div className="absolute right-3 top-3 flex flex-wrap items-center gap-1.5">
          {article.category ? (
            <span className="rounded-full bg-[#0b0b0e]/85 backdrop-blur-sm border border-white/10 px-2.5 py-0.5 text-[10px] font-bold text-white">
              {article.category}
            </span>
          ) : null}
          {article.is_hot ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[10px] font-extrabold text-on-primary">
              <Star className="h-2.5 w-2.5 fill-current" />
              داغ
            </span>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <Link href={`/mag/${encodeURIComponent(article.slug)}`}>
          <h3 className="line-clamp-2 text-sm font-extrabold leading-6 text-on-surface transition-colors group-hover:text-accent">
            {article.title}
          </h3>
        </Link>

        {summary ? (
          <p className="line-clamp-2 text-xs leading-5 text-on-surface-variant">
            {summary}
          </p>
        ) : null}

        {article.tags && article.tags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {article.tags.slice(0, 2).map((tag) => (
              <Link
                key={tag.id}
                href={`/mag/tag/${encodeURIComponent(tag.slug)}`}
                className="rounded-full border border-outline-variant bg-surface-lowest px-2 py-0.5 text-[10px] font-medium text-on-surface-variant hover:border-accent hover:text-accent"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-2 border-t border-outline-variant pt-3 text-[11px] text-on-surface-variant">
          <span className="truncate">
            {article.published_at_iso
              ? formatJalaliDate(article.published_at_iso)
              : article.author?.display_name ?? "تحریریه گیم‌رک"}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-accent" />
            {formatReadingTime(article.reading_time_sec)}
          </span>
        </div>
      </div>
    </article>
  );
}
