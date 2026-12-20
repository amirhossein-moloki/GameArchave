use sqlx::SqlitePool;

use crate::auth::RateLimiter;
use crate::cache::TtlCache;
use crate::config::AppConfig;

#[derive(Clone)]
pub struct AppState {
    pub pool: SqlitePool,
    pub config: AppConfig,
    pub cache: TtlCache,
    pub rate_limiter: RateLimiter,
}
