export interface ApiErrorBody {
  error: string;
}

export interface SubscriptionPlan {
  id: number;
  code: string;
  name_fa: string;
  name_en: string;
  duration_days: number;
  price_toman: number;
  is_active: boolean;
  customization_tier: string;
  allow_theme_colors: boolean;
  allow_custom_banner: boolean;
  allow_section_layout: boolean;
  allow_custom_design_request: boolean;
  created_at: string;
}

export interface StoreRequest {
  id: number;
  store_name: string;
  owner_name: string;
  phone: string;
  email: string;
  city: string;
  note: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface SubmitStoreRequestInput {
  store_name: string;
  owner_name: string;
  phone: string;
  email: string;
  city?: string;
  note?: string;
}

export type UserRole = "super_admin" | "admin" | "store_owner";

export interface AdminSession {
  id: number;
  username: string;
  email: string | null;
  role: UserRole;
  store_id: number | null;
  is_super_admin: boolean;
  csrf_token: string;
  is_new_account?: boolean;
}

export interface LoginInput {
  username: string;
  password: string;
}

export interface ForgotPasswordInput {
  email: string;
}

export interface ResetPasswordInput {
  email: string;
  otp: string;
  new_password: string;
}

export interface OkMessageResponse {
  ok: boolean;
  message?: string;
}

// --- Storefront & Master Catalog Types ---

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
  image_path: string | null;
  is_active: boolean;
  display_order: number;
  name_fa: string;
  description_fa: string;
  name_en: string;
  description_en: string;
}

export interface AgeRating {
  id: number;
  code: string;
  label: string;
  minimum_age: number | null;
  is_active: boolean;
  display_order: number;
}

export interface GameMode {
  id: number;
  code: string;
  is_active: boolean;
  display_order: number;
  name_fa: string;
  name_en: string;
}

export interface Company {
  id: number;
  slug: string;
  name_fa: string;
  name_en: string;
  description_fa: string;
  description_en: string;
  banner_path: string | null;
  logo_path: string | null;
  is_active: boolean;
  display_order: number;
}

export interface StoreCompanySummary extends Company {
  game_count: number;
  sample_cover_path: string | null;
}

export interface MediaItem {
  id: number;
  game_id: number;
  media_type: string;
  source_type: string;
  file_path: string | null;
  external_url: string | null;
  embed_provider: string | null;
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
  company_id: number | null;
  company_slug: string | null;
  company_name: string | null;
  release_date: string | null;
  status: string;
  is_featured: boolean;
  like_count: number;
  is_liked: boolean;
  platforms: Platform[];
  has_ps4?: boolean;
  has_ps5?: boolean;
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
  images: MediaItem[];
  videos: MediaItem[];
  created_at: string;
  updated_at: string;
}

export interface PlanEntitlements {
  customization_tier: string;
  allow_theme_colors: boolean;
  allow_custom_banner: boolean;
  allow_section_layout: boolean;
  allow_custom_design_request: boolean;
}

export interface StoreCustomization {
  store_id: number;
  theme_preset: string;
  primary_color: string;
  accent_color: string;
  hero_title_fa: string;
  hero_title_en: string;
  hero_subtitle_fa: string;
  hero_subtitle_en: string;
  hero_banner_path: string | null;
  section_config: Record<string, unknown>;
  social_links: Record<string, string>;
  updated_at: string;
}

export interface PublicTaxonomies {
  platforms: Platform[];
  categories: Category[];
  age_ratings: AgeRating[];
  game_modes: GameMode[];
  companies: Company[];
}

export interface StoreInfoResponse {
  id: number;
  slug: string;
  name_fa: string;
  name_en: string;
  logo_path: string | null;
  customization: StoreCustomization;
  entitlements: PlanEntitlements;
  taxonomies: PublicTaxonomies;
  csrf_token: string;
}

export interface PaginatedGamesResponse {
  items: GameSummary[];
  total_count: number;
  page: number;
  per_page: number;
  total_pages: number;
}

export interface GameDetailResponse {
  detail: GameDetail;
  related: GameSummary[];
}

export interface StoreCompanyDetailResponse {
  company: Company;
  games: GameSummary[];
}

export interface LikeState {
  game_id: number;
  store_id: number;
  liked: boolean;
  like_count: number;
}

// --- Store Owner & Platform Admin Types ---

export interface StoreRecord {
  id: number;
  slug: string;
  name_fa: string;
  name_en: string;
  logo_path: string | null;
  is_active: boolean;
  current_plan_id: number | null;
  subscription_status: string;
  subscription_starts_at: string | null;
  subscription_expires_at: string | null;
  is_accessible: boolean;
  remaining_days: number;
  remaining_hours: number;
  plan: SubscriptionPlan | null;
  created_at: string;
  updated_at: string;
}

export interface StoreDashboard {
  store: StoreRecord;
  entitlements: PlanEntitlements;
  total_published_games: number;
  enabled_games_count: number;
}

export interface SubscriptionPayment {
  id: number;
  store_id: number;
  plan_id: number;
  idempotency_key: string;
  amount_toman: number;
  payment_method: string;
  reference_code: string;
  note: string;
  recorded_by_admin_id: number | null;
  paid_at: string;
  created_at: string;
}

export interface SubscriptionHistory {
  id: number;
  store_id: number;
  plan_id: number | null;
  payment_id: number | null;
  idempotency_key: string;
  action: string;
  days_added: number;
  previous_expires_at: string | null;
  new_expires_at: string | null;
  performed_by_admin_id: number | null;
  note: string;
  created_at: string;
}

export interface StoreBillingResponse {
  payments: SubscriptionPayment[];
  history: SubscriptionHistory[];
}

export interface StoreGameItem {
  game_id: number;
  slug: string;
  title_fa: string;
  title_en: string;
  ps4_cover_path: string | null;
  ps5_cover_path: string | null;
  release_date: string | null;
  is_featured: boolean;
  master_has_ps4: boolean;
  master_has_ps5: boolean;
  is_available: boolean;
  has_ps4: boolean;
  has_ps5: boolean;
  categories: string[];
  updated_at: string | null;
}

export interface StoreCustomizationResponse {
  customization: StoreCustomization;
  entitlements: PlanEntitlements;
}

export interface CustomDesignRequest {
  id: number;
  store_id: number;
  store_slug: string | null;
  store_name_fa: string | null;
  requested_by_admin_id: number | null;
  title: string;
  description: string;
  reference_url: string | null;
  requested_sections: unknown;
  status: string;
  admin_note: string;
  reviewed_by_admin_id: number | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  total_games: number;
  published_games: number;
  draft_games: number;
  archived_games: number;
  total_likes: number;
  active_categories: number;
  top_liked: GameSummary[];
}

export interface AdminDashboardResponse {
  stats: DashboardStats;
  games: GameSummary[];
  total_count: number;
}

export interface AdminUser {
  id: number;
  username: string;
  email: string | null;
  role: UserRole;
  store_id: number | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface AdminActivityLog {
  id: number;
  administrator_id: number | null;
  administrator_username: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  result: string;
  summary: string;
  created_at: string;
}

export interface WebsiteSettings {
  site_name_fa: string;
  site_name_en: string;
  site_description_fa: string;
  site_description_en: string;
  logo_path: string;
  favicon_path: string;
  games_per_page: number;
  featured_limit: number;
  default_language: string;
  maintenance_mode: boolean;
}


