export interface BlogMedia {
  id: number;
  url?: string | null;
  storage_key?: string | null;
  alt_text?: string | null;
  title?: string | null;
  width?: number | null;
  height?: number | null;
  mime?: string | null;
  variants?: Record<string, string>;
}

export interface BlogAuthor {
  user?: number;
  display_name: string;
  bio?: string | null;
  avatar?: BlogMedia | string | null;
}

export interface BlogCategory {
  id: number;
  slug: string;
  name: string;
  description?: string | null;
  order?: number;
  parent?: { id: number; slug: string; name: string } | null;
  icon?: BlogMedia | string | null;
}

export interface BlogTag {
  id: number;
  slug: string;
  name: string;
}

export interface BlogSeries {
  id: number;
  title?: string;
  name?: string;
  slug?: string;
  description?: string | null;
}

export interface BlogArticle {
  id: number;
  slug: string;
  title: string;
  excerpt?: string | null;
  short_description?: string | null;
  reading_time_sec?: number | null;
  status?: string;
  is_hot?: boolean;
  published_at?: string | null;
  published_at_iso?: string | null;
  updated_at_iso?: string | null;
  author?: BlogAuthor | null;
  category?: string | null;
  cover_image?: BlogMedia | null;
  views_count?: number;
  likes_count?: number;
  comments_count?: number;
  tags?: BlogTag[];
}

export interface BlogContentBlock {
  id?: string;
  type: string;
  data?: Record<string, unknown>;
  settings?: Record<string, unknown>;
  meta?: Record<string, unknown>;
}

export interface BlogArticleDetail extends BlogArticle {
  content?: string | null;
  content_blocks?: BlogContentBlock[] | null;
  blocks?: BlogContentBlock[] | null;
  canonical_url?: string | null;
  series?: BlogSeries | null;
  seo_title?: string | null;
  seo_description?: string | null;
  og_image?: BlogMedia | null;
  related_articles?: BlogArticle[];
  structured_data?: Record<string, unknown> | null;
}

export interface BlogComment {
  id: number;
  author_name?: string | null;
  user?: string | number | null;
  body?: string;
  content?: string;
  created_at?: string | null;
  replies?: BlogComment[];
}

export interface BlogPodcastCategory {
  id: number;
  title: string;
  slug: string;
  icon?: BlogMedia | string | null;
  is_active?: boolean;
}

export interface BlogPodcast {
  id: number;
  title: string;
  slug: string;
  category?: number | null;
  category_detail?: BlogPodcastCategory | null;
  episode_number?: number | null;
  cover_image?: BlogMedia | string | null;
  audio_file?: BlogMedia | string | null;
  video_file?: BlogMedia | string | null;
  video_url?: string | null;
  media_type?: string | null;
  description?: string | null;
  duration?: string | number | null;
  published_date?: string | null;
  published_date_jalali?: string | null;
  view_count?: number;
  is_active?: boolean;
}

export interface BlogGalleryItem {
  id: number;
  image?: BlogMedia | string | null;
  caption?: string | null;
  order?: number;
  link?: string | null;
  is_active?: boolean;
}

export interface BlogPaginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
