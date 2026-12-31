import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  Clock,
  Star,
  User,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleCard } from "@/components/blog/article-card";
import { ArticleComments } from "@/components/blog/article-comments";
import { ArticleContent } from "@/components/blog/article-content";
import { BlogSidebar } from "@/components/blog/blog-sidebar";
import {
  CopyArticleLinkButton,
  ReadingProgressBar,
} from "@/components/blog/reading-progress";
import {
  blogMediaUrl,
  fetchArticleComments,
  fetchBlogArticle,
  fetchBlogArticles,
  fetchBlogCategories,
  fetchBlogSeries,
  fetchBlogTags,
  fetchRelatedArticles,
  formatReadingTime,
} from "@/lib/blog-api";
import { formatJalaliDate, formatNumber } from "@/lib/format";
import {
  absoluteUrl,
  BRAND,
  breadcrumbJsonLd,
  SITE_URL,
} from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const article = await fetchBlogArticle(decodedSlug);
  if (!article) return { title: "مقاله یافت نشد" };

  const title = article.seo_title || article.title;
  const description =
    article.seo_description ||
    article.excerpt ||
    article.short_description ||
    undefined;
  const canonical =
    article.canonical_url || absoluteUrl(`/mag/${encodeURIComponent(decodedSlug)}`);
  const ogImg =
    blogMediaUrl(article.og_image) ?? blogMediaUrl(article.cover_image);
  const absoluteOgImg = ogImg ? absoluteUrl(ogImg) : undefined;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "article",
      locale: "fa_IR",
      url: canonical,
      title,
      description,
      publishedTime: article.published_at_iso ?? undefined,
      modifiedTime: article.updated_at_iso ?? undefined,
      images: absoluteOgImg ? [{ url: absoluteOgImg }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: absoluteOgImg ? [absoluteOgImg] : undefined,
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

  const [
    relatedFromApi,
    fallbackLatest,
    comments,
    categories,
    tags,
    series,
    popular,
  ] = await Promise.all([
    article.related_articles?.length
      ? Promise.resolve(article.related_articles)
      : fetchRelatedArticles(decodedSlug),
    fetchBlogArticles({ page_size: 5 }),
    fetchArticleComments(decodedSlug),
    fetchBlogCategories(),
    fetchBlogTags(),
    fetchBlogSeries(),
    fetchBlogArticles({ page_size: 4, ordering: "-views_count" }),
  ]);

  const related = (
    relatedFromApi.length > 0
      ? relatedFromApi
      : fallbackLatest.results.filter((a) => a.slug !== decodedSlug)
  ).slice(0, 4);

  const cover = blogMediaUrl(article.cover_image);
  const blocks = article.content_blocks ?? article.blocks ?? null;

  const articleUrl =
    article.canonical_url || absoluteUrl(`/mag/${encodeURIComponent(decodedSlug)}`);
  const hasStructuredData =
    article.structured_data &&
    typeof article.structured_data === "object" &&
    !Array.isArray(article.structured_data) &&
    Object.keys(article.structured_data).length > 0;
  const jsonLd = hasStructuredData
    ? article.structured_data
    : {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.seo_title || article.title,
    description: article.seo_description || article.excerpt || "",
    url: articleUrl,
    mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
    inLanguage: "fa-IR",
    image: cover ? [absoluteUrl(cover)] : undefined,
    datePublished: article.published_at_iso ?? undefined,
    dateModified: article.updated_at_iso ?? article.published_at_iso ?? undefined,
    author: {
      "@type": "Person",
      name: article.author?.display_name ?? `تحریریه ${BRAND.nameFa}`,
    },
    publisher: {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: `${BRAND.nameFa} (${BRAND.nameEn})`,
      alternateName: [BRAND.nameFaSpaced, BRAND.nameEn],
      logo: {
        "@type": "ImageObject",
        url: absoluteUrl(BRAND.logoPath),
      },
    },
  };

  const breadcrumbLd = breadcrumbJsonLd([
    { name: BRAND.nameFa, path: "/" },
    { name: "مجله", path: "/mag" },
    { name: article.title },
  ]);

  return (
    <div className="flex flex-col gap-10">
      <ReadingProgressBar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      {/* Exact Sayra Two-Column Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Right Column: Main Article wrapped in one large rounded dark card */}
        <article className="lg:col-span-8 xl:col-span-9 rounded-2xl border border-outline-variant/80 bg-surface-low p-5 sm:p-8 lg:p-10 flex flex-col gap-6 lg:gap-7">
          {/* 1. Breadcrumb */}
          <nav
            aria-label="مسیر صفحه"
            className="flex flex-wrap items-center gap-1.5 text-xs lg:text-[13px] text-on-surface-variant"
          >
            <Link href="/" className="hover:text-accent">
              گیم‌رک
            </Link>
            <ChevronLeft className="h-3.5 w-3.5 text-outline" />
            <Link href="/mag" className="hover:text-accent">
              مجله
            </Link>
            {article.category ? (
              <>
                <ChevronLeft className="h-3.5 w-3.5 text-outline" />
                <span className="text-on-surface">{article.category}</span>
              </>
            ) : null}
            <ChevronLeft className="h-3.5 w-3.5 text-outline" />
            <span className="text-on-surface-variant truncate max-w-xs sm:max-w-md">
              {article.title}
            </span>
          </nav>

          {/* 2. Hero / Title & Metadata Block */}
          <header className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {article.category ? (
                <span className="rounded-full bg-surface-container border border-outline-variant px-3 py-1 text-[11px] font-bold text-on-surface">
                  {article.category}
                </span>
              ) : null}
              {article.is_hot ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-[11px] font-extrabold text-on-primary">
                  <Star className="h-3 w-3 fill-current" />
                  مقاله ویژه
                </span>
              ) : null}
            </div>

            <h1 className="text-[22px] sm:text-[26px] lg:text-[32px] font-extrabold leading-[1.45] text-white">
              {article.title}
            </h1>

            {article.excerpt || article.short_description ? (
              <p className="text-[14.5px] sm:text-[15.5px] lg:text-[16.5px] leading-[1.95] text-on-surface-variant">
                {article.excerpt || article.short_description}
              </p>
            ) : null}

            {/* Metadata & Share Bar */}
            <div className="border-y border-outline-variant py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs lg:text-[13px] text-on-surface-variant">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                  <User className="h-4 w-4 text-accent" />
                  {article.author?.display_name ?? "تحریریه گیم‌رک"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-4 w-4 text-outline" />
                  {article.published_at_iso
                    ? formatJalaliDate(article.published_at_iso)
                    : article.published_at || "منتشرشده"}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-outline" />
                  {formatReadingTime(article.reading_time_sec)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Star className="h-4 w-4 text-outline" />
                  {formatNumber(article.views_count ?? 0)} بازدید
                </span>
              </div>

              <CopyArticleLinkButton />
            </div>
          </header>

          {/* 3. Cover Image */}
          {cover ? (
            <figure className="aspect-[16/9] w-full overflow-hidden rounded-xl border border-outline-variant bg-surface-lowest">
              <img
                src={cover}
                alt={article.cover_image?.alt_text || article.title}
                className="w-full h-full object-cover"
              />
            </figure>
          ) : null}

          {/* 4. Collapsible TOC + Rich Article Body */}
          <ArticleContent content={article.content} blocks={blocks} />

          {/* 5. Article Bottom Footer Bar (matching Sayra) */}
          <div className="border-t border-outline-variant pt-6">
            <div className="rounded-xl border border-outline-variant bg-surface-container/50 p-4 flex flex-wrap items-center justify-between gap-3">
              <CopyArticleLinkButton />
              <Link
                href="/mag"
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-accent hover:underline"
              >
                مشاهده همه مقاله‌ها
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* 6. Comments */}
          <ArticleComments slug={decodedSlug} initialComments={comments} />
        </article>

        {/* Left Column: Same Full Blog Sidebar */}
        <div className="lg:col-span-4 xl:col-span-3">
          <BlogSidebar
            categories={categories}
            tags={tags}
            series={series}
            popular={popular.results}
            activeSort="latest"
            activeHot={false}
          />
        </div>
      </div>

      {/* Full-Width 4-Column Related Articles Below Both Columns (exact Sayra layout) */}
      {related.length > 0 ? (
        <section className="border-t border-outline-variant pt-8 flex flex-col gap-5">
          <h2 className="text-xl font-extrabold text-on-surface">
            مقاله‌های مرتبط
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {related.map((item) => (
              <ArticleCard key={item.id} article={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
