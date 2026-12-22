export interface Platform {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
  display_order: number;
}

export interface Category {
  id: number;
  slug: string;
  name_fa: string;
  name_en: string;
  description_fa: string;
  description_en: string;
}

export interface GameMode {
  id: number;
  code: string;
  name_fa: string;
  name_en: string;
}

export interface BackendMediaItem {
  id: number;
  game_id: number;
  media_type: 'image' | 'video';
  source_type: 'uploaded_file' | 'external_url';
  file_path: string | null;
  external_url: string | null;
  embed_provider: 'youtube' | 'vimeo' | 'aparat' | null;
  embed_id: string | null;
  thumbnail_path: string | null;
  title: string;
  alt_text: string;
  mime_type: string | null;
  file_size_bytes: number | null;
  display_order: number;
}

export interface GameSummary {
  id: number;
  slug: string;
  title: string;
  description: string;
  ps4_cover_path: string | null;
  ps5_cover_path: string | null;
  age_rating_label: string | null;
  age_rating_code: string | null;
  release_date: string | null;
  status: 'draft' | 'published' | 'archived';
  is_featured: boolean;
  like_count: number;
  is_liked: boolean;
  platforms: Platform[];
}

export interface GameDetail {
  summary: GameSummary;
  title_fa: string;
  description_fa: string;
  title_en: string;
  description_en: string;
  age_rating_id: number | null;
  categories: Category[];
  game_modes: GameMode[];
  images: BackendMediaItem[];
  videos: BackendMediaItem[];
  created_at: string;
  updated_at: string;
}

export interface GameDetailResponse {
  detail: GameDetail;
  related: GameSummary[];
}

export type GameMediaType = 'cover' | 'screenshot' | 'trailer' | 'gameplay' | 'video';

export interface GameMedia {
  id: string;
  gameId: string;
  type: GameMediaType;
  title?: string;
  altText?: string;
  url: string;
  embedUrl?: string;
  thumbnailUrl?: string;
  provider?: 'youtube' | 'vimeo' | 'aparat' | 'local';
  isFeatured?: boolean;
  sortOrder?: number;
}

export interface PaginatedGamesResponse {
  items: GameSummary[];
  total_count: number;
  page: number;
  per_page: number;
  total_pages: number;
}

export interface LikeState {
  game_id: number;
  liked: boolean;
  like_count: number;
}

export type Lang = 'en' | 'fa';
export type SortOption = 'newest' | 'most_liked' | 'az' | 'za' | 'oldest' | 'recently_added';
