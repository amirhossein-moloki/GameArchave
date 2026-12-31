use std::sync::Arc;

use gamerack::cache::RedisService;
use gamerack::config::AppConfig;
use gamerack::db;
use gamerack::handlers::build_router;
use gamerack::media::LocalStorage;
use gamerack::services::{admin, email_otp};
use gamerack::state::AppState;
use tokio::net::TcpListener;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "gamerack=info,tower_http=info".into()),
        )
        .init();

    let config = AppConfig::from_env();
    tokio::fs::create_dir_all(&config.uploads_dir).await?;

    let pool = db::init_pool(&config.database_url, config.db_max_connections).await?;
    admin::ensure_initial_super_admin(&pool, &config).await?;

    let redis = RedisService::connect(&config.redis_url, &config.app_env, config.cache_ttl_secs).await;
    if config.seed_demo {
        gamerack::services::demo_seed::seed_demo_data(&pool, &config, &redis).await?;
    }

    let state = AppState {
        pool,
        config: config.clone(),
        redis,
        media_storage: Arc::new(LocalStorage::new(config.uploads_dir.clone())),
        email_sender: email_otp::build_email_sender(&config),
    };

    let app = build_router(state);
    let listener = TcpListener::bind(&config.bind_addr).await?;
    tracing::info!(addr = %config.bind_addr, "GameRack server listening");

    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .with_graceful_shutdown(shutdown_signal())
    .await?;

    Ok(())
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
    tracing::info!("Shutdown signal received");
}
