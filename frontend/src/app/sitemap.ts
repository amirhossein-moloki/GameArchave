import type { MetadataRoute } from "next";
import {
  fetchBlogArticles,
  fetchBlogCategories,
  fetchBlogTags,
} from "@/lib/blog-api";

export const dynamic = "force-dynamic";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://gamerack.ir").replace(
  /\/+$/,
  "",
);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const baseRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE_URL}/request`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/mag`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE_URL}/mag/series`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/mag/podcasts`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/mag/gallery`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
  ];

  const [articlesData, categories, tags] = await Promise.all([
    fetchBlogArticles({ page_size: 100 }),
    fetchBlogCategories(),
    fetchBlogTags(),
  ]);

  const articleEntries: MetadataRoute.Sitemap = articlesData.results.map((a) => ({
    url: `${SITE_URL}/mag/${encodeURIComponent(a.slug)}`,
    lastModified: a.updated_at_iso ? new Date(a.updated_at_iso) : now,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const categoryEntries: MetadataRoute.Sitemap = categories.map((c) => ({
    url: `${SITE_URL}/mag/category/${encodeURIComponent(c.slug)}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  const tagEntries: MetadataRoute.Sitemap = tags.map((t) => ({
    url: `${SITE_URL}/mag/tag/${encodeURIComponent(t.slug)}`,
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.5,
  }));

  return [...baseRoutes, ...articleEntries, ...categoryEntries, ...tagEntries];
}
