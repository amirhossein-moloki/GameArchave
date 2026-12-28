use std::sync::Arc;

use phonepro::cache::RedisService;
use phonepro::config::AppConfig;
use phonepro::handlers::build_router;
use phonepro::media::LocalStorage;
use phonepro::services::email_otp::InMemoryEmailSender;
use phonepro::state::AppState;
use sqlx::postgres::{PgConnectOptions, PgPoolOptions};
use sqlx::PgPool;
use std::str::FromStr;
use tempfile::TempDir;
use uuid::Uuid;

#[allow(dead_code)]
pub struct TestHarness {
    pub pool: PgPool,
    pub redis: RedisService,
    pub config: AppConfig,
    pub email_sender: Arc<InMemoryEmailSender>,
    pub router: axum::Router,
    pub _temp_dir: TempDir,
    pub schema_name: String,
}

pub async fn setup_test_harness() -> TestHarness {
    let temp_dir = tempfile::tempdir().expect("tempdir");
    let base_db_url = std::env::var("DATABASE_URL")
        .unwrap_or_else(|_| "postgres://phonepro:phonepro@127.0.0.1:5436/phonepro".to_string());
    let redis_url =
        std::env::var("REDIS_URL").unwrap_or_else(|_| "redis://127.0.0.1:6380".to_string());

    let schema_name = format!("test_{}", Uuid::new_v4().simple());

    // Create isolated schema
    let admin_pool = PgPoolOptions::new()
        .max_connections(2)
        .connect(&base_db_url)
        .await
        .expect("connect to postgres");
    sqlx::query(&format!("CREATE SCHEMA IF NOT EXISTS {schema_name}"))
        .execute(&admin_pool)
        .await
        .expect("create schema");
    admin_pool.close().await;

    let schema_for_hook = schema_name.clone();
    let connect_opts = PgConnectOptions::from_str(&base_db_url).expect("pg url");
    let pool = PgPoolOptions::new()
        .max_connections(5)
        .after_connect(move |conn, _meta| {
            let s = schema_for_hook.clone();
            Box::pin(async move {
                sqlx::query(&format!("SET search_path TO {s}, public"))
                    .execute(conn)
                    .await?;
                Ok(())
            })
        })
        .connect_with(connect_opts)
        .await
        .expect("connect test pool");

    sqlx::migrate!("./migrations")
        .run(&pool)
        .await
        .expect("run migrations");

    let mut config = AppConfig::from_env();
    config.app_env = schema_name.clone();
    config.database_url = base_db_url;
    config.redis_url = redis_url.clone();
    config.uploads_dir = temp_dir.path().join("uploads");
    config.cookie_secure = false;
    config.initial_super_admin_user = Some("superadmin".to_string());
    config.initial_super_admin_password = Some("SuperAdmin123!".to_string());
    config.initial_super_admin_email = Some("superadmin@phonepro.local".to_string());
    config.otp_hmac_secret = "test-otp-secret-key".to_string();

    tokio::fs::create_dir_all(&config.uploads_dir).await.unwrap();

    let redis = RedisService::connect(&redis_url, &config.app_env, 60).await;
    let email_sender = Arc::new(InMemoryEmailSender::new());
    let media_storage = Arc::new(LocalStorage::new(config.uploads_dir.clone()));

    let state = AppState {
        pool: pool.clone(),
        config: config.clone(),
        redis: redis.clone(),
        media_storage,
        email_sender: email_sender.clone(),
    };
    let router = build_router(state);

    TestHarness {
        pool,
        redis,
        config,
        email_sender,
        router,
        _temp_dir: temp_dir,
        schema_name,
    }
}
