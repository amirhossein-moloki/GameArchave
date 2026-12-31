import type {
  BlogArticle,
  BlogArticleDetail,
  BlogAuthor,
  BlogCategory,
  BlogComment,
  BlogGalleryItem,
  BlogMedia,
  BlogPaginated,
  BlogPodcast,
  BlogPodcastCategory,
  BlogSeries,
  BlogTag,
} from "./blog-types";

const SERVER_BLOG_API_BASE = (
  process.env.BLOG_API_URL || "http://blog:8000"
).replace(/\/+$/, "");

function normalizeUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (trimmed.startsWith("/blog-media/") || trimmed.startsWith("/blog-static/")) {
    return trimmed;
  }
  if (trimmed.startsWith("/media/")) {
    return `/blog-media/${trimmed.slice("/media/".length)}`;
  }
  if (trimmed.startsWith("/")) {
    return trimmed;
  }
  return `/blog-media/${trimmed.replace(/^\/+/, "")}`;
}

export function blogMediaUrl(
  media: BlogMedia | string | null | undefined,
  preferredVariant?: string,
): string | null {
  if (!media) return null;
  if (typeof media === "string") return normalizeUrl(media);
  if (preferredVariant && media.variants?.[preferredVariant]) {
    return normalizeUrl(media.variants[preferredVariant]);
  }
  return normalizeUrl(media.url ?? media.storage_key ?? null);
}

export function formatReadingTime(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return "۳ دقیقه مطالعه";
  const mins = Math.max(1, Math.round(seconds / 60));
  return `${new Intl.NumberFormat("fa-IR").format(mins)} دقیقه مطالعه`;
}

export function extractList<T>(data: BlogPaginated<T> | T[] | null | undefined): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return Array.isArray(data.results) ? data.results : [];
}

export async function blogFetch<T>(
  path: string,
  options?: { revalidate?: number },
): Promise<T | null> {
  const isServer = typeof window === "undefined";
  const base = isServer ? SERVER_BLOG_API_BASE : "/blog";
  const url = `${base}${path.startsWith("/") ? path : `/${path}`}`;

  try {
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      next: { revalidate: options?.revalidate ?? 60 },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as unknown;
    // Django StandardResponseRenderer wraps payloads in { data, messagesList }
    if (
      json &&
      typeof json === "object" &&
      "data" in json &&
      "messagesList" in json
    ) {
      return (json as { data: T }).data;
    }
    return json as T;
  } catch {
    return null;
  }
}

export async function fetchBlogArticles(params?: {
  page?: number;
  page_size?: number;
  category?: string;
  tags?: string;
  series?: string | number;
  search?: string;
  is_hot?: boolean;
  ordering?: string;
}): Promise<BlogPaginated<BlogArticle>> {
  const qs = new URLSearchParams();
  qs.set("lang", "fa");
  if (params?.page && params.page > 1) qs.set("page", String(params.page));
  if (params?.page_size) qs.set("page_size", String(params.page_size));
  if (params?.category) qs.set("category", params.category);
  if (params?.tags) qs.set("tags", params.tags);
  if (params?.series) qs.set("series", String(params.series));
  if (params?.search) qs.set("search", params.search);
  if (params?.is_hot) qs.set("is_hot", "true");
  if (params?.ordering) qs.set("ordering", params.ordering);

  const data = await blogFetch<BlogPaginated<BlogArticle> | BlogArticle[]>(
    `/api/articles/?${qs.toString()}`,
    { revalidate: 60 },
  );
  if (!data) return { count: 0, next: null, previous: null, results: [] };
  if (Array.isArray(data)) {
    return { count: data.length, next: null, previous: null, results: data };
  }
  return {
    count: data.count ?? 0,
    next: data.next ?? null,
    previous: data.previous ?? null,
    results: Array.isArray(data.results) ? data.results : [],
  };
}

export async function fetchBlogArticle(slug: string): Promise<BlogArticleDetail | null> {
  return blogFetch<BlogArticleDetail>(
    `/api/articles/${encodeURIComponent(slug)}/?lang=fa`,
    { revalidate: 60 },
  );
}

export async function fetchRelatedArticles(slug: string): Promise<BlogArticle[]> {
  const data = await blogFetch<BlogArticle[] | BlogPaginated<BlogArticle>>(
    `/api/articles/${encodeURIComponent(slug)}/related/?lang=fa`,
    { revalidate: 120 },
  );
  return extractList(data);
}

export async function fetchArticleComments(slug: string): Promise<BlogComment[]> {
  const data = await blogFetch<BlogComment[] | BlogPaginated<BlogComment>>(
    `/api/articles/${encodeURIComponent(slug)}/comments/`,
    { revalidate: 30 },
  );
  return extractList(data);
}

export async function fetchBlogCategories(): Promise<BlogCategory[]> {
  const data = await blogFetch<BlogCategory[] | BlogPaginated<BlogCategory>>(
    "/api/categories/",
    { revalidate: 300 },
  );
  return extractList(data);
}

export async function fetchBlogTags(): Promise<BlogTag[]> {
  const data = await blogFetch<BlogTag[] | BlogPaginated<BlogTag>>(
    "/api/tags/",
    { revalidate: 300 },
  );
  return extractList(data);
}

export async function fetchBlogSeries(): Promise<BlogSeries[]> {
  const data = await blogFetch<BlogSeries[] | BlogPaginated<BlogSeries>>(
    "/api/series/",
    { revalidate: 300 },
  );
  return extractList(data);
}

export async function fetchBlogAuthors(): Promise<BlogAuthor[]> {
  const data = await blogFetch<BlogAuthor[] | BlogPaginated<BlogAuthor>>(
    "/api/authors/",
    { revalidate: 300 },
  );
  return extractList(data);
}

export async function fetchPodcastCategories(): Promise<BlogPodcastCategory[]> {
  const data = await blogFetch<
    BlogPodcastCategory[] | BlogPaginated<BlogPodcastCategory>
  >("/api/podcast-categories/?is_active=true", { revalidate: 300 });
  return extractList(data);
}

export async function fetchPodcasts(categoryId?: string): Promise<BlogPodcast[]> {
  const qs = new URLSearchParams({ is_active: "true" });
  if (categoryId) qs.set("category", categoryId);
  const data = await blogFetch<BlogPodcast[] | BlogPaginated<BlogPodcast>>(
    `/api/podcasts/?${qs.toString()}`,
    { revalidate: 120 },
  );
  return extractList(data);
}

export async function fetchGalleryItems(): Promise<BlogGalleryItem[]> {
  const data = await blogFetch<BlogGalleryItem[] | BlogPaginated<BlogGalleryItem>>(
    "/api/gallery/?is_active=true",
    { revalidate: 300 },
  );
  return extractList(data);
}
