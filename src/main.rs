use phonepro::auth::RateLimiter;
use phonepro::cache::TtlCache;
use phonepro::config::AppConfig;
use phonepro::db;
use phonepro::handlers::build_router;
use phonepro::services::admin;
use phonepro::state::AppState;
use tokio::net::TcpListener;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "phonepro=info,tower_http=info".into()),
        )
        .init();

    let config = AppConfig::from_env();
    tokio::fs::create_dir_all(&config.uploads_dir).await?;

    let pool = db::init_pool(&config.database_url, config.db_max_connections).await?;
    admin::ensure_initial_super_admin(&pool, &config).await?;
    let cache = TtlCache::new(config.cache_ttl_secs, config.cache_max_entries);
    if config.seed_demo {
        phonepro::services::demo_seed::seed_demo_data(&pool, &config, &cache).await?;
    }

    let state = AppState {
        pool,
        cache,
        rate_limiter: RateLimiter::new(2048),
        config: config.clone(),
    };

    let app = build_router(state);
    let listener = TcpListener::bind(&config.bind_addr).await?;
    tracing::info!(addr = %config.bind_addr, "PhonePro server listening");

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
