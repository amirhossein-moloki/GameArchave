use std::sync::Arc;

use sqlx::PgPool;

use crate::cache::RedisService;
use crate::config::AppConfig;
use crate::media::MediaStorage;
use crate::services::email_otp::EmailSender;

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub config: AppConfig,
    pub redis: RedisService,
    pub media_storage: Arc<dyn MediaStorage>,
    pub email_sender: Arc<dyn EmailSender>,
}
