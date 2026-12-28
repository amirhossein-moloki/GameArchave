mod common;

use std::time::Duration;

use phonepro::cache::RedisService;
use phonepro::error::AppError;
use phonepro::i18n::{t, Lang};
use sqlx::Row;

#[tokio::test]
async fn test_postgres_migrations_and_seed_data() {
    let h = common::setup_test_harness().await;

    let lang_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM languages")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    assert_eq!(lang_count, 2);

    let role_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM roles")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    assert_eq!(role_count, 3); // super_admin, admin, store_owner

    let plat_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM platforms")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    assert_eq!(plat_count, 2);

    let pegi_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM age_ratings")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    assert_eq!(pegi_count, 5);

    let mode_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM game_modes")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    assert_eq!(mode_count, 8);

    let plan_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM subscription_plans")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    assert_eq!(plan_count, 3); // basic, pro, enterprise

    let row = sqlx::query("SELECT value FROM website_settings WHERE key = 'default_language'")
        .fetch_one(&h.pool)
        .await
        .unwrap();
    let default_lang: String = row.get("value");
    assert_eq!(default_lang, "fa");
}

#[tokio::test]
async fn test_redis_cache_fail_open_and_rate_limiter_fail_closed() {
    let h = common::setup_test_harness().await;
    assert!(h.redis.ping().await);

    // Cache set / get / invalidate
    h.redis
        .set_json("unit:sample", &vec!["ps4".to_string(), "ps5".to_string()])
        .await;
    let cached: Option<Vec<String>> = h.redis.get_json("unit:sample").await;
    assert_eq!(cached, Some(vec!["ps4".to_string(), "ps5".to_string()]));

    h.redis.invalidate_prefix("unit:").await;
    let after_inv: Option<Vec<String>> = h.redis.get_json("unit:sample").await;
    assert_eq!(after_inv, None);

    // Rate limiter atomic INCR/EXPIRE
    for _ in 0..3 {
        h.redis
            .check_and_increment_rate_limit("unit_rl", 3, Duration::from_secs(60))
            .await
            .expect("within limit");
    }
    let over = h
        .redis
        .check_and_increment_rate_limit("unit_rl", 3, Duration::from_secs(60))
        .await;
    assert!(matches!(over, Err(AppError::RateLimited)));

    // Unreachable Redis: cache fails open (None), rate limiter fails closed (503 ServiceUnavailable)
    let down_redis = RedisService::connect("redis://127.0.0.1:63999", "down_test", 60).await;
    assert!(!down_redis.ping().await);
    assert_eq!(down_redis.get_json::<String>("any").await, None);
    let rl_down = down_redis
        .check_and_increment_rate_limit("login:1.2.3.4", 5, Duration::from_secs(60))
        .await;
    assert!(matches!(rl_down, Err(AppError::ServiceUnavailable(_))));
}

#[tokio::test]
async fn test_i18n_translations() {
    assert_eq!(Lang::from_code("en"), Some(Lang::En));
    assert_eq!(Lang::from_code("fa"), Some(Lang::Fa));
    assert_eq!(Lang::Fa.dir(), "rtl");
    assert_eq!(Lang::En.dir(), "ltr");
    assert!(!t(Lang::Fa, "nav_home").is_empty());
    assert!(!t(Lang::En, "nav_home").is_empty());
}
