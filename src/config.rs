use std::env;
use std::path::PathBuf;

/// Application configuration loaded from environment variables with resource-conscious defaults.
#[derive(Debug, Clone)]
pub struct AppConfig {
    pub bind_addr: String,
    pub database_url: String,
    pub uploads_dir: PathBuf,
    pub max_image_bytes: usize,
    pub max_video_bytes: usize,
    pub db_max_connections: u32,
    pub cache_ttl_secs: u64,
    pub cache_max_entries: usize,
    pub cookie_secure: bool,
    pub trust_proxy_headers: bool,
    pub guest_session_days: i64,
    pub guest_renew_threshold_hours: i64,
    pub admin_session_idle_hours: i64,
    pub admin_session_max_hours: i64,
    pub initial_super_admin_user: Option<String>,
    pub initial_super_admin_password: Option<String>,
    pub seed_demo: bool,
}

impl AppConfig {
    pub fn from_env() -> Self {
        Self {
            bind_addr: env::var("BIND_ADDR").unwrap_or_else(|_| "127.0.0.1:8080".to_string()),
            database_url: env::var("DATABASE_URL")
                .unwrap_or_else(|_| "sqlite://phonepro.db?mode=rwc".to_string()),
            uploads_dir: PathBuf::from(
                env::var("UPLOADS_DIR").unwrap_or_else(|_| "uploads".to_string()),
            ),
            max_image_bytes: env_usize("MAX_IMAGE_BYTES", 10 * 1024 * 1024), // 10 MB
            max_video_bytes: env_usize("MAX_VIDEO_BYTES", 150 * 1024 * 1024), // 150 MB
            db_max_connections: env_u32("DB_MAX_CONNECTIONS", 5),
            cache_ttl_secs: env_u64("CACHE_TTL_SECS", 300),
            cache_max_entries: env_usize("CACHE_MAX_ENTRIES", 64),
            cookie_secure: env_bool("COOKIE_SECURE", true),
            trust_proxy_headers: env_bool("TRUST_PROXY_HEADERS", true),
            guest_session_days: env_i64("GUEST_SESSION_DAYS", 90),
            guest_renew_threshold_hours: env_i64("GUEST_RENEW_THRESHOLD_HOURS", 24),
            admin_session_idle_hours: env_i64("ADMIN_SESSION_IDLE_HOURS", 8),
            admin_session_max_hours: env_i64("ADMIN_SESSION_MAX_HOURS", 24),
            initial_super_admin_user: env::var("INITIAL_SUPER_ADMIN_USER").ok(),
            initial_super_admin_password: env::var("INITIAL_SUPER_ADMIN_PASSWORD").ok(),
            seed_demo: env_bool("SEED_DEMO", false),
        }
    }
}

fn env_usize(key: &str, default: usize) -> usize {
    env::var(key).ok().and_then(|v| v.parse().ok()).unwrap_or(default)
}

fn env_u32(key: &str, default: u32) -> u32 {
    env::var(key).ok().and_then(|v| v.parse().ok()).unwrap_or(default)
}

fn env_u64(key: &str, default: u64) -> u64 {
    env::var(key).ok().and_then(|v| v.parse().ok()).unwrap_or(default)
}

fn env_i64(key: &str, default: i64) -> i64 {
    env::var(key).ok().and_then(|v| v.parse().ok()).unwrap_or(default)
}

fn env_bool(key: &str, default: bool) -> bool {
    env::var(key)
        .ok()
        .map(|v| matches!(v.to_lowercase().as_str(), "1" | "true" | "yes"))
        .unwrap_or(default)
}
