export interface Platform {
  id: number;
  code: string;
  name: string;
  is_active: boolean;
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
