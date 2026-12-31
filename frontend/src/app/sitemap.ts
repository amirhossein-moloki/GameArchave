import type { MetadataRoute } from "next";
import {
  fetchBlogArticles,
  fetchBlogCategories,
  fetchBlogTags,
} from "@/lib/blog-api";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

const API_BASE = (process.env.API_URL || "http://backend:8080").replace(
  /\/+$/,
  "",
);

async function fetchJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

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

  const [articlesData, categories, tags, stores] = await Promise.all([
    fetchBlogArticles({ page_size: 100 }),
    fetchBlogCategories(),
    fetchBlogTags(),
    fetchJson<Array<{ slug: string; updated_at?: string }>>(
      `${API_BASE}/api/stores`,
    ),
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

  const storeEntries: MetadataRoute.Sitemap = [];
  for (const s of stores ?? []) {
    const slug = encodeURIComponent(s.slug);
    const lastMod = s.updated_at ? new Date(s.updated_at) : now;
    storeEntries.push(
      { url: `${SITE_URL}/${slug}`, lastModified: lastMod, changeFrequency: "daily", priority: 0.8 },
      { url: `${SITE_URL}/${slug}/companies`, lastModified: lastMod, changeFrequency: "weekly", priority: 0.6 },
    );

    const gamesData = await fetchJson<{ items?: Array<{ slug: string }> }>(
      `${API_BASE}/api/stores/${slug}/games?per_page=50`,
    );
    for (const g of gamesData?.items ?? []) {
      storeEntries.push({
        url: `${SITE_URL}/${slug}/games/${encodeURIComponent(g.slug)}`,
        lastModified: lastMod,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  }

  return [
    ...baseRoutes,
    ...articleEntries,
    ...categoryEntries,
    ...tagEntries,
    ...storeEntries,
  ];
}
