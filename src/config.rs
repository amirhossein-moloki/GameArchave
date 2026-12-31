use std::env;
use std::path::PathBuf;

/// Application configuration loaded from environment variables with resource-conscious defaults.
#[derive(Debug, Clone)]
pub struct AppConfig {
    pub app_env: String,
    pub bind_addr: String,
    pub database_url: String,
    pub redis_url: String,
    pub uploads_dir: PathBuf,
    pub max_image_bytes: usize,
    pub max_video_bytes: usize,
    pub db_max_connections: u32,
    pub cache_ttl_secs: u64,
    pub cookie_secure: bool,
    pub trust_proxy_headers: bool,
    pub cors_allow_origin: Option<String>,
    pub guest_session_days: i64,
    pub guest_renew_threshold_hours: i64,
    pub admin_session_idle_hours: i64,
    pub admin_session_max_hours: i64,
    pub initial_super_admin_user: Option<String>,
    pub initial_super_admin_password: Option<String>,
    pub initial_super_admin_email: Option<String>,
    pub otp_hmac_secret: String,
    pub smtp_host: String,
    pub smtp_port: u16,
    pub smtp_username: String,
    pub smtp_password: String,
    pub smtp_from_email: String,
    pub zibal_merchant: String,
    pub zibal_callback_url: String,
    pub ai_api_key: String,
    pub skip_otp: bool,
    pub seed_demo: bool,
}

impl AppConfig {
    pub fn from_env() -> Self {
        Self {
            app_env: env::var("APP_ENV").unwrap_or_else(|_| "dev".to_string()),
            bind_addr: env::var("BIND_ADDR").unwrap_or_else(|_| "0.0.0.0:8080".to_string()),
            database_url: env::var("DATABASE_URL").unwrap_or_else(|_| {
                "postgres://phonepro:phonepro@127.0.0.1:5436/phonepro".to_string()
            }),
            redis_url: env::var("REDIS_URL")
                .unwrap_or_else(|_| "redis://127.0.0.1:6380".to_string()),
            uploads_dir: PathBuf::from(
                env::var("UPLOADS_DIR").unwrap_or_else(|_| "uploads".to_string()),
            ),
            max_image_bytes: env_usize("MAX_IMAGE_BYTES", 10 * 1024 * 1024), // 10 MB
            max_video_bytes: env_usize("MAX_VIDEO_BYTES", 150 * 1024 * 1024), // 150 MB
            db_max_connections: env_u32("DB_MAX_CONNECTIONS", 10),
            cache_ttl_secs: env_u64("CACHE_TTL_SECS", 300),
            cookie_secure: env_bool("COOKIE_SECURE", true),
            trust_proxy_headers: env_bool("TRUST_PROXY_HEADERS", true),
            cors_allow_origin: env::var("CORS_ALLOW_ORIGIN")
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty()),
            guest_session_days: env_i64("GUEST_SESSION_DAYS", 90),
            guest_renew_threshold_hours: env_i64("GUEST_RENEW_THRESHOLD_HOURS", 24),
            admin_session_idle_hours: env_i64("ADMIN_SESSION_IDLE_HOURS", 8),
            admin_session_max_hours: env_i64("ADMIN_SESSION_MAX_HOURS", 24),
            initial_super_admin_user: env::var("INITIAL_SUPER_ADMIN_USER")
                .ok()
                .filter(|s| !s.trim().is_empty()),
            initial_super_admin_password: env::var("INITIAL_SUPER_ADMIN_PASSWORD")
                .ok()
                .filter(|s| !s.trim().is_empty()),
            initial_super_admin_email: env::var("INITIAL_SUPER_ADMIN_EMAIL").ok(),
            otp_hmac_secret: env::var("OTP_HMAC_SECRET")
                .unwrap_or_else(|_| "dev-otp-hmac-secret-change-in-production".to_string()),
            smtp_host: env::var("SMTP_HOST").unwrap_or_default(),
            smtp_port: env_u16("SMTP_PORT", 587),
            smtp_username: env::var("SMTP_USERNAME").unwrap_or_default(),
            smtp_password: env::var("SMTP_PASSWORD").unwrap_or_default(),
            smtp_from_email: env::var("SMTP_FROM_EMAIL")
                .unwrap_or_else(|_| "noreply@phonepro.local".to_string()),
            zibal_merchant: env::var("ZIBAL_MERCHANT")
                .unwrap_or_default()
                .trim()
                .to_string(),
            zibal_callback_url: env::var("ZIBAL_CALLBACK_URL")
                .unwrap_or_else(|_| "http://localhost:8095/store/admin/billing/pay".to_string())
                .trim()
                .to_string(),
            ai_api_key: env::var("AI_API_KEY")
                .unwrap_or_default()
                .trim()
                .to_string(),
            skip_otp: env_bool("SKIP_OTP", false),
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

fn env_u16(key: &str, default: u16) -> u16 {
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
