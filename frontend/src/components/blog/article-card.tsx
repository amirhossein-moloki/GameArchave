import { Clock, Eye, Flame, Newspaper } from "lucide-react";
import Link from "next/link";
import { blogMediaUrl, formatReadingTime } from "@/lib/blog-api";
import type { BlogArticle } from "@/lib/blog-types";
import { formatJalaliDate, formatNumber } from "@/lib/format";

interface ArticleCardProps {
  article: BlogArticle;
}

export function ArticleCard({ article }: ArticleCardProps) {
  const cover = blogMediaUrl(article.cover_image, "medium") ?? blogMediaUrl(article.cover_image);
  const avatar = blogMediaUrl(article.author?.avatar);
  const summary = article.excerpt || article.short_description || "";

  return (
    <article className="group flex flex-col rounded-md overflow-hidden bg-surface-low border border-outline-variant hover:border-accent/60 transition-colors">
      <Link
        href={`/mag/${encodeURIComponent(article.slug)}`}
        className="relative aspect-[16/9] overflow-hidden bg-surface-lowest block"
      >
        {cover ? (
          <img
            src={cover}
            alt={article.cover_image?.alt_text || article.title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-outline bg-gradient-to-br from-surface-container to-surface-lowest">
            <Newspaper className="h-9 w-9 opacity-45" />
          </div>
        )}

        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          {article.category ? (
            <span className="rounded bg-[#0b0b0e]/85 backdrop-blur-sm border border-white/10 px-2 py-0.5 text-[10px] font-bold text-accent">
              {article.category}
            </span>
          ) : null}
          {article.is_hot ? (
            <span className="inline-flex items-center gap-0.5 rounded bg-error-container/90 border border-error/40 px-2 py-0.5 text-[10px] font-bold text-on-error-container">
              <Flame className="h-3 w-3" />
              داغ
            </span>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-col flex-1 p-4 gap-3">
        <div className="flex items-center gap-3 text-[11px] text-on-surface-variant">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3 text-accent" />
            {formatReadingTime(article.reading_time_sec)}
          </span>
          {article.published_at_iso ? (
            <span>{formatJalaliDate(article.published_at_iso)}</span>
          ) : article.published_at ? (
            <span>{article.published_at.slice(0, 10)}</span>
          ) : null}
        </div>

        <Link href={`/mag/${encodeURIComponent(article.slug)}`}>
          <h3 className="text-base font-extrabold text-on-surface leading-snug line-clamp-2 group-hover:text-accent transition-colors">
            {article.title}
          </h3>
        </Link>

        {summary ? (
          <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-2 flex-1">
            {summary}
          </p>
        ) : (
          <div className="flex-1" />
        )}

        {article.tags && article.tags.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {article.tags.slice(0, 2).map((tag) => (
              <Link
                key={tag.id}
                href={`/mag/tag/${encodeURIComponent(tag.slug)}`}
                className="rounded-full bg-surface-lowest border border-outline-variant px-2 py-0.5 text-[10px] font-medium text-on-surface-variant hover:border-accent hover:text-accent transition-colors"
              >
                #{tag.name}
              </Link>
            ))}
          </div>
        ) : null}

        <div className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2 text-[11px] text-on-surface-variant">
          <div className="flex items-center gap-2 min-w-0">
            {avatar ? (
              <img
                src={avatar}
                alt={article.author?.display_name ?? "نویسنده"}
                className="h-6 w-6 rounded-full object-cover border border-outline-variant shrink-0"
              />
            ) : (
              <span className="h-6 w-6 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-[10px] font-bold text-accent shrink-0">
                {(article.author?.display_name ?? "گ").slice(0, 1)}
              </span>
            )}
            <span className="truncate font-medium">
              {article.author?.display_name ?? "تحریریه گیم‌رک"}
            </span>
          </div>

          <span className="inline-flex items-center gap-1 shrink-0 text-outline">
            <Eye className="h-3.5 w-3.5" />
            {formatNumber(article.views_count ?? 0)}
          </span>
        </div>
      </div>
    </article>
  );
}
