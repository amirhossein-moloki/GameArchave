use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum GameStatus {
    Draft,
    Published,
    Archived,
}

impl GameStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Draft => "draft",
            Self::Published => "published",
            Self::Archived => "archived",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "draft" => Some(Self::Draft),
            "published" => Some(Self::Published),
            "archived" => Some(Self::Archived),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RoleCode {
    SuperAdmin,
    Admin,
    StoreOwner,
}

impl RoleCode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::SuperAdmin => "super_admin",
            Self::Admin => "admin",
            Self::StoreOwner => "store_owner",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "super_admin" => Some(Self::SuperAdmin),
            "admin" => Some(Self::Admin),
            "store_owner" => Some(Self::StoreOwner),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Platform {
    pub id: i64,
    pub code: String,
    pub name: String,
    pub is_active: bool,
    pub display_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Category {
    pub id: i64,
    pub slug: String,
    pub image_path: Option<String>,
    pub is_active: bool,
    pub display_order: i64,
    pub name_fa: String,
    pub description_fa: String,
    pub name_en: String,
    pub description_en: String,
}

impl Category {
    pub fn localized_name(&self, lang: &str) -> &str {
        if lang == "en" && !self.name_en.is_empty() {
            &self.name_en
        } else {
            &self.name_fa
        }
    }

    pub fn localized_description(&self, lang: &str) -> &str {
        if lang == "en" && !self.description_en.is_empty() {
            &self.description_en
        } else {
            &self.description_fa
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgeRating {
    pub id: i64,
    pub code: String,
    pub label: String,
    pub minimum_age: Option<i64>,
    pub is_active: bool,
    pub display_order: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameMode {
    pub id: i64,
    pub code: String,
    pub is_active: bool,
    pub display_order: i64,
    pub name_fa: String,
    pub name_en: String,
}

impl GameMode {
    pub fn localized_name(&self, lang: &str) -> &str {
        if lang == "en" && !self.name_en.is_empty() {
            &self.name_en
        } else {
            &self.name_fa
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaItem {
    pub id: i64,
    pub game_id: i64,
    pub media_type: String,
    pub source_type: String,
    pub file_path: Option<String>,
    pub external_url: Option<String>,
    pub embed_provider: Option<String>,
    pub embed_id: Option<String>,
    pub thumbnail_path: Option<String>,
    pub title: String,
    pub alt_text: String,
    pub mime_type: Option<String>,
    pub file_size_bytes: Option<i64>,
    pub display_order: i64,
}

impl MediaItem {
    pub fn embed_src(&self) -> Option<String> {
        match (self.embed_provider.as_deref(), self.embed_id.as_deref()) {
            (Some("youtube"), Some(id)) => {
                Some(format!("https://www.youtube-nocookie.com/embed/{}", id))
            }
            (Some("vimeo"), Some(id)) => Some(format!("https://player.vimeo.com/video/{}", id)),
            (Some("aparat"), Some(id)) => Some(format!(
                "https://www.aparat.com/video/video/embed/videohash/{}/vt/frame",
                id
            )),
            _ => None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Company {
    pub id: i64,
    pub slug: String,
    pub name_fa: String,
    pub name_en: String,
    pub description_fa: String,
    pub description_en: String,
    pub banner_path: Option<String>,
    pub logo_path: Option<String>,
    pub is_active: bool,
    pub display_order: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameSummary {
    pub id: i64,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub ps4_cover_path: Option<String>,
    pub ps5_cover_path: Option<String>,
    pub age_rating_label: Option<String>,
    pub age_rating_code: Option<String>,
    pub company_id: Option<i64>,
    pub company_slug: Option<String>,
    pub company_name: Option<String>,
    pub release_date: Option<String>,
    pub status: String,
    pub is_featured: bool,
    pub like_count: i64,
    pub is_liked: bool,
    pub platforms: Vec<Platform>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub has_ps4: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub has_ps5: Option<bool>,
}

impl GameSummary {
    pub fn primary_cover(&self) -> Option<&str> {
        self.ps5_cover_path
            .as_deref()
            .or(self.ps4_cover_path.as_deref())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameDetail {
    pub summary: GameSummary,
    pub title_fa: String,
    pub description_fa: String,
    pub title_en: String,
    pub description_en: String,
    pub age_rating_id: Option<i64>,
    pub categories: Vec<Category>,
    pub game_modes: Vec<GameMode>,
    pub images: Vec<MediaItem>,
    pub videos: Vec<MediaItem>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdminUser {
    pub id: i64,
    pub username: String,
    pub email: Option<String>,
    pub role: RoleCode,
    pub store_id: Option<i64>,
    pub is_active: bool,
    pub last_login_at: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AdminActivityLog {
    pub id: i64,
    pub administrator_id: Option<i64>,
    pub administrator_username: Option<String>,
    pub action: String,
    pub entity_type: String,
    pub entity_id: String,
    pub result: String,
    pub summary: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WebsiteSettings {
    pub site_name_fa: String,
    pub site_name_en: String,
    pub site_description_fa: String,
    pub site_description_en: String,
    pub logo_path: String,
    pub favicon_path: String,
    pub games_per_page: i64,
    pub featured_limit: i64,
    pub default_language: String,
    pub maintenance_mode: bool,
}

impl WebsiteSettings {
    pub fn localized_site_name(&self, lang: &str) -> &str {
        if lang == "en" && !self.site_name_en.is_empty() {
            &self.site_name_en
        } else {
            &self.site_name_fa
        }
    }

    pub fn localized_site_description(&self, lang: &str) -> &str {
        if lang == "en" && !self.site_description_en.is_empty() {
            &self.site_description_en
        } else {
            &self.site_description_fa
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubscriptionPlan {
    pub id: i64,
    pub code: String,
    pub name_fa: String,
    pub name_en: String,
    pub duration_days: i32,
    pub price_toman: i64,
    pub is_active: bool,
    pub customization_tier: String,
    pub allow_theme_colors: bool,
    pub allow_custom_banner: bool,
    pub allow_section_layout: bool,
    pub allow_custom_design_request: bool,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlanEntitlements {
    pub customization_tier: String,
    pub allow_theme_colors: bool,
    pub allow_custom_banner: bool,
    pub allow_section_layout: bool,
    pub allow_custom_design_request: bool,
}

impl Default for PlanEntitlements {
    fn default() -> Self {
        Self {
            customization_tier: "basic".to_string(),
            allow_theme_colors: false,
            allow_custom_banner: false,
            allow_section_layout: false,
            allow_custom_design_request: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Store {
    pub id: i64,
    pub slug: String,
    pub name_fa: String,
    pub name_en: String,
    pub logo_path: Option<String>,
    pub is_active: bool,
    pub current_plan_id: Option<i64>,
    pub subscription_status: String,
    pub subscription_starts_at: Option<String>,
    pub subscription_expires_at: Option<String>,
    pub is_accessible: bool,
    pub remaining_days: i64,
    pub remaining_hours: i64,
    pub plan: Option<SubscriptionPlan>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubscriptionPayment {
    pub id: i64,
    pub store_id: i64,
    pub plan_id: i64,
    pub idempotency_key: String,
    pub amount_toman: i64,
    pub payment_method: String,
    pub reference_code: String,
    pub note: String,
    pub recorded_by_admin_id: Option<i64>,
    pub paid_at: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubscriptionHistory {
    pub id: i64,
    pub store_id: i64,
    pub plan_id: Option<i64>,
    pub payment_id: Option<i64>,
    pub idempotency_key: String,
    pub action: String,
    pub days_added: i32,
    pub previous_expires_at: Option<String>,
    pub new_expires_at: Option<String>,
    pub performed_by_admin_id: Option<i64>,
    pub note: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoreGameItem {
    pub game_id: i64,
    pub slug: String,
    pub title_fa: String,
    pub title_en: String,
    pub ps4_cover_path: Option<String>,
    pub ps5_cover_path: Option<String>,
    pub release_date: Option<String>,
    pub is_featured: bool,
    pub master_has_ps4: bool,
    pub master_has_ps5: bool,
    pub is_available: bool,
    pub has_ps4: bool,
    pub has_ps5: bool,
    #[serde(default)]
    pub categories: Vec<String>,
    pub updated_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoreCustomization {
    pub store_id: i64,
    pub theme_preset: String,
    pub primary_color: String,
    pub accent_color: String,
    pub hero_title_fa: String,
    pub hero_title_en: String,
    pub hero_subtitle_fa: String,
    pub hero_subtitle_en: String,
    pub hero_banner_path: Option<String>,
    pub section_config: Value,
    pub social_links: Value,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicStoreInfo {
    pub id: i64,
    pub slug: String,
    pub name_fa: String,
    pub name_en: String,
    pub logo_path: Option<String>,
    pub customization: StoreCustomization,
    pub entitlements: PlanEntitlements,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomDesignRequest {
    pub id: i64,
    pub store_id: i64,
    pub store_slug: Option<String>,
    pub store_name_fa: Option<String>,
    pub requested_by_admin_id: Option<i64>,
    pub title: String,
    pub description: String,
    pub reference_url: Option<String>,
    pub requested_sections: Value,
    pub status: String,
    pub admin_note: String,
    pub reviewed_by_admin_id: Option<i64>,
    pub reviewed_at: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoreRequest {
    pub id: i64,
    pub store_name: String,
    pub owner_name: String,
    pub phone: String,
    pub email: String,
    pub city: String,
    pub note: String,
    pub status: String,
    pub reviewed_by_admin_id: Option<i64>,
    pub created_at: String,
    pub updated_at: String,
}
