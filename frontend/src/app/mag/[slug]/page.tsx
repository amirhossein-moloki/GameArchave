import { ArrowRight, Clock, Eye, Heart, Layers, Tag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleCard } from "@/components/blog/article-card";
import { ArticleComments } from "@/components/blog/article-comments";
import { ArticleContent } from "@/components/blog/article-content";
import {
  CopyArticleLinkButton,
  ReadingProgressBar,
} from "@/components/blog/reading-progress";
import {
  blogMediaUrl,
  fetchArticleComments,
  fetchBlogArticle,
  fetchRelatedArticles,
  formatReadingTime,
} from "@/lib/blog-api";
import { formatJalaliDate, formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await fetchBlogArticle(decodeURIComponent(slug));
  if (!article) {
    return { title: "مقاله یافت نشد" };
  }
  const ogImg =
    blogMediaUrl(article.og_image) ?? blogMediaUrl(article.cover_image);

  return {
    title: article.seo_title || article.title,
    description:
      article.seo_description || article.excerpt || article.short_description || undefined,
    alternates: article.canonical_url
      ? { canonical: article.canonical_url }
      : undefined,
    openGraph: {
      type: "article",
      title: article.seo_title || article.title,
      description:
        article.seo_description || article.excerpt || article.short_description || undefined,
      publishedTime: article.published_at_iso ?? undefined,
      modifiedTime: article.updated_at_iso ?? undefined,
      images: ogImg ? [{ url: ogImg }] : undefined,
    },
  };
}

export default async function MagArticleDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const article = await fetchBlogArticle(decodedSlug);

  if (!article) {
    notFound();
  }

  const [relatedFromApi, comments] = await Promise.all([
    article.related_articles?.length
      ? Promise.resolve(article.related_articles)
      : fetchRelatedArticles(decodedSlug),
    fetchArticleComments(decodedSlug),
  ]);

  const cover = blogMediaUrl(article.cover_image);
  const avatar = blogMediaUrl(article.author?.avatar);
  const blocks = article.content_blocks ?? article.blocks ?? null;

  // Use Django's structured_data when provided, else build clean Article JSON-LD
  const jsonLd = article.structured_data ?? {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.seo_title || article.title,
    description: article.seo_description || article.excerpt || "",
    image: cover ? [cover] : undefined,
    datePublished: article.published_at_iso ?? undefined,
    dateModified: article.updated_at_iso ?? article.published_at_iso ?? undefined,
    author: {
      "@type": "Person",
      name: article.author?.display_name ?? "تحریریه گیم‌رک",
    },
    publisher: {
      "@type": "Organization",
      name: "گیم‌رک (GameRack)",
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "مجله گیم‌رک", item: "/mag" },
      { "@type": "ListItem", position: 2, name: article.title },
    ],
  };

  return (
    <article className="max-w-4xl mx-auto flex flex-col gap-7">
      <ReadingProgressBar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      {/* Breadcrumb */}
      <nav aria-label="مسیر صفحه" className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
        <Link href="/mag" className="inline-flex items-center gap-1 hover:text-accent">
          <ArrowRight className="h-3.5 w-3.5" />
          مجله گیم‌رک
        </Link>
        <span>/</span>
        {article.category ? (
          <>
            <span className="text-accent font-semibold">{article.category}</span>
            <span>/</span>
          </>
        ) : null}
        <span className="text-on-surface truncate max-w-xs">{article.title}</span>
      </nav>

      {/* Header */}
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {article.category ? (
            <span className="rounded bg-primary-container px-2.5 py-0.5 text-[11px] font-bold text-white">
              {article.category}
            </span>
          ) : null}
          {article.series ? (
            <Link
              href="/mag/series"
              className="inline-flex items-center gap-1 rounded bg-surface-container border border-outline-variant px-2.5 py-0.5 text-[11px] font-semibold text-accent hover:border-accent"
            >
              <Layers className="h-3 w-3" />
              {article.series.title || article.series.name}
            </Link>
          ) : null}
        </div>

        <h1 className="font-display text-3xl sm:text-5xl text-on-surface leading-[1.2]">
          {article.title}
        </h1>

        {article.excerpt || article.short_description ? (
          <p className="text-base text-on-surface-variant leading-relaxed">
            {article.excerpt || article.short_description}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4 border-y border-outline-variant py-3.5 text-xs text-on-surface-variant">
          <div className="flex items-center gap-2.5">
            {avatar ? (
              <img
                src={avatar}
                alt={article.author?.display_name ?? "نویسنده"}
                className="h-8 w-8 rounded-full object-cover border border-outline-variant"
              />
            ) : (
              <span className="h-8 w-8 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center font-bold text-accent">
                {(article.author?.display_name ?? "گ").slice(0, 1)}
              </span>
            )}
            <div className="flex flex-col">
              <span className="font-bold text-on-surface">
                {article.author?.display_name ?? "تحریریه گیم‌رک"}
              </span>
              <span className="text-[11px] text-outline">
                {article.published_at_iso
                  ? formatJalaliDate(article.published_at_iso)
                  : article.published_at || "منتشرشده"}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px]">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5 text-accent" />
              {formatReadingTime(article.reading_time_sec)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3.5 w-3.5" />
              {formatNumber(article.views_count ?? 0)}
            </span>
            <span className="inline-flex items-center gap-1">
              <Heart className="h-3.5 w-3.5" />
              {formatNumber(article.likes_count ?? 0)}
            </span>
            <CopyArticleLinkButton />
          </div>
        </div>
      </header>

      {/* Cover Image */}
      {cover ? (
        <figure className="rounded-md overflow-hidden border border-outline-variant bg-surface-lowest">
          <img
            src={cover}
            alt={article.cover_image?.alt_text || article.title}
            className="w-full max-h-[520px] object-cover"
          />
        </figure>
      ) : null}

      {/* Body */}
      <ArticleContent content={article.content} blocks={blocks} />

      {/* Tags */}
      {article.tags && article.tags.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-outline-variant">
          <Tag className="h-4 w-4 text-accent shrink-0" />
          {article.tags.map((tag) => (
            <Link
              key={tag.id}
              href={`/mag/tag/${encodeURIComponent(tag.slug)}`}
              className="rounded-full bg-surface-low border border-outline-variant px-3 py-1 text-xs font-semibold text-on-surface-variant hover:border-accent hover:text-accent transition-colors"
            >
              #{tag.name}
            </Link>
          ))}
        </div>
      ) : null}

      {/* Related Articles */}
      {relatedFromApi.length > 0 ? (
        <section className="flex flex-col gap-4 pt-6 border-t border-outline-variant">
          <h2 className="text-lg font-extrabold text-on-surface">مقالات مرتبط</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {relatedFromApi.slice(0, 3).map((item) => (
              <ArticleCard key={item.id} article={item} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Comments */}
      <ArticleComments slug={decodedSlug} initialComments={comments} />
    </article>
  );
}
