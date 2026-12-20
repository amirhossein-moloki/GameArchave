use phonepro::cache::TtlCache;
use phonepro::db;
use phonepro::i18n::{t, Lang};
use sqlx::Row;
use tempfile::tempdir;

#[tokio::test]
async fn test_migrations_wal_and_seed_data() {
    let dir = tempdir().unwrap();
    let db_path = dir.path().join("test.db");
    let url = format!("sqlite://{}", db_path.display());

    let pool = db::init_pool(&url, 3).await.expect("init_pool failed");

    let journal: String = sqlx::query_scalar("PRAGMA journal_mode;")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(journal.to_lowercase(), "wal");

    let lang_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM languages")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(lang_count, 2);

    let role_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM roles")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(role_count, 2);

    let plat_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM platforms")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(plat_count, 2);

    let pegi_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM age_ratings")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(pegi_count, 5);

    let mode_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM game_modes")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(mode_count, 8);

    let row = sqlx::query("SELECT value FROM website_settings WHERE key = 'default_language'")
        .fetch_one(&pool)
        .await
        .unwrap();
    let default_lang: String = row.get("value");
    assert_eq!(default_lang, "fa");
}

#[tokio::test]
async fn test_bounded_ttl_cache() {
    let cache = TtlCache::new(60, 2);
    cache.set("k1", 10i32).await;
    cache.set("k2", 20i32).await;
    assert_eq!(*cache.get::<i32>("k1").await.unwrap(), 10);

    // Adding a 3rd entry should evict one to stay bounded at max_entries=2
    cache.set("k3", 30i32).await;
    let mut present_count = 0;
    for k in ["k1", "k2", "k3"] {
        if cache.get::<i32>(k).await.is_some() {
            present_count += 1;
        }
    }
    assert!(present_count <= 2);

    cache.invalidate_prefix("k").await;
    assert!(cache.get::<i32>("k3").await.is_none());
}

#[test]
fn test_i18n_directions() {
    assert_eq!(Lang::Fa.dir(), "rtl");
    assert_eq!(Lang::En.dir(), "ltr");
    assert_eq!(t(Lang::Fa, "nav_games"), "بازی‌ها");
    assert_eq!(t(Lang::En, "nav_games"), "Games");
}

#[tokio::test]
async fn test_demo_seed_idempotent() {
    let dir = tempdir().unwrap();
    let db_path = dir.path().join("demo_seed.db");
    let url = format!("sqlite://{}", db_path.display());
    let mut cfg = phonepro::config::AppConfig::from_env();
    cfg.uploads_dir = dir.path().join("uploads");

    let pool = db::init_pool(&url, 3).await.unwrap();
    let cache = TtlCache::new(60, 64);

    phonepro::services::demo_seed::seed_demo_data(&pool, &cfg, &cache)
        .await
        .unwrap();
    // Second call must be idempotent
    phonepro::services::demo_seed::seed_demo_data(&pool, &cfg, &cache)
        .await
        .unwrap();

    let pub_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM games WHERE status = 'published'")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(pub_count, 6);

    let total_games: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM games")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(total_games, 8);
}
