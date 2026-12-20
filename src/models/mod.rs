use serde::{Deserialize, Serialize};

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
}

impl RoleCode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::SuperAdmin => "super_admin",
            Self::Admin => "admin",
        }
    }

    pub fn from_str(s: &str) -> Option<Self> {
        match s {
            "super_admin" => Some(Self::SuperAdmin),
            "admin" => Some(Self::Admin),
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
pub struct GameSummary {
    pub id: i64,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub ps4_cover_path: Option<String>,
    pub ps5_cover_path: Option<String>,
    pub age_rating_label: Option<String>,
    pub age_rating_code: Option<String>,
    pub release_date: Option<String>,
    pub status: String,
    pub is_featured: bool,
    pub like_count: i64,
    pub is_liked: bool,
    pub platforms: Vec<Platform>,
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
    pub role: RoleCode,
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
