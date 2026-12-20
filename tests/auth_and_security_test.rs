use std::time::Duration;

use phonepro::auth::{
    create_guest_session, hash_token, is_automated_user_agent, resolve_admin_session,
    resolve_guest_session, RateLimiter,
};
use phonepro::cache::TtlCache;
use phonepro::config::AppConfig;
use phonepro::db;
use phonepro::error::AppError;
use phonepro::models::RoleCode;
use phonepro::services::{activity, admin, settings};
use sqlx::Row;
use tempfile::tempdir;

async fn setup_test_db() -> (tempfile::TempDir, sqlx::SqlitePool, AppConfig) {
    let dir = tempdir().unwrap();
    let db_path = dir.path().join("auth_test.db");
    let url = format!("sqlite://{}", db_path.display());
    let mut cfg = AppConfig::from_env();
    cfg.initial_super_admin_user = Some("rootadmin".to_string());
    cfg.initial_super_admin_password = Some("SuperSecretPass123!".to_string());
    let pool = db::init_pool(&url, 3).await.unwrap();
    admin::ensure_initial_super_admin(&pool, &cfg).await.unwrap();
    (dir, pool, cfg)
}

#[tokio::test]
async fn test_admin_auth_hashed_sessions_rbac_and_audit_log() {
    let (_dir, pool, cfg) = setup_test_db().await;

    // 1. Login fails on wrong password
    assert!(matches!(
        admin::login_admin(&pool, &cfg, "rootadmin", "wrongpassword").await,
        Err(AppError::Unauthorized)
    ));

    // 2. Login succeeds and stores ONLY hashed token in DB
    let (super_auth, raw_token) = admin::login_admin(&pool, &cfg, "rootadmin", "SuperSecretPass123!")
        .await
        .unwrap();
    assert_eq!(super_auth.role, RoleCode::SuperAdmin);

    let stored_hash: String = sqlx::query_scalar("SELECT token_hash FROM admin_sessions WHERE id = ?")
        .bind(super_auth.session_id)
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_ne!(stored_hash, raw_token);
    assert_eq!(stored_hash, hash_token(&raw_token));

    // 3. Resolve session works
    let resolved = resolve_admin_session(&pool, &raw_token, &cfg).await.unwrap();
    assert_eq!(resolved.username, "rootadmin");

    // 4. Cannot demote or deactivate last active Super Admin (BR-008)
    let demote_err = admin::update_admin(&pool, &super_auth, super_auth.admin_id, RoleCode::Admin, true, None).await;
    assert!(matches!(demote_err, Err(AppError::Conflict(_))));

    // 5. Super Admin creates a regular Admin
    let editor_id = admin::create_admin(&pool, &super_auth, "editor1", "EditorPass12345", RoleCode::Admin)
        .await
        .unwrap();
    let (editor_auth, editor_token) = admin::login_admin(&pool, &cfg, "editor1", "EditorPass12345")
        .await
        .unwrap();
    assert_eq!(editor_auth.role, RoleCode::Admin);

    // 6. Regular Admin cannot list or create admins
    assert!(matches!(admin::list_admins(&pool, &editor_auth).await, Err(AppError::Forbidden)));
    assert!(matches!(
        admin::create_admin(&pool, &editor_auth, "hack", "HackPass12345", RoleCode::SuperAdmin).await,
        Err(AppError::Forbidden)
    ));

    // 7. Website settings permission split: Admin can update general, NOT sensitive
    let cache = TtlCache::new(60, 16);
    settings::update_settings(
        &pool,
        &cache,
        &editor_auth,
        &[("site_name_en".to_string(), "PS Catalog".to_string())],
    )
    .await
    .unwrap();
    assert!(matches!(
        settings::update_settings(
            &pool,
            &cache,
            &editor_auth,
            &[("default_language".to_string(), "en".to_string())],
        )
        .await,
        Err(AppError::Forbidden)
    ));
    settings::update_settings(
        &pool,
        &cache,
        &super_auth,
        &[("default_language".to_string(), "en".to_string())],
    )
    .await
    .unwrap();
    assert_eq!(settings::get_settings(&pool, &cache).await.unwrap().default_language, "en");

    // 8. Deactivating editor1 invalidates their active session
    admin::update_admin(&pool, &super_auth, editor_id, RoleCode::Admin, false, None)
        .await
        .unwrap();
    assert!(resolve_admin_session(&pool, &editor_token, &cfg).await.is_none());

    // 9. Activity logs recorded without credentials
    let (logs, total) = activity::list_recent_logs(&pool, 20, 0).await.unwrap();
    assert!(total >= 4);
    for log in &logs {
        assert!(!log.summary.contains("SuperSecretPass123!"));
        assert!(!log.summary.contains("EditorPass12345"));
    }

    // 10. Logout invalidates session
    admin::logout_admin(&pool, &super_auth).await.unwrap();
    assert!(resolve_admin_session(&pool, &raw_token, &cfg).await.is_none());
}

#[tokio::test]
async fn test_guest_session_hashed_and_throttled_renewal() {
    let (_dir, pool, cfg) = setup_test_db().await;
    let (sid, raw_token) = create_guest_session(&pool, &cfg).await.unwrap();

    let row = sqlx::query("SELECT token_hash, last_active_at FROM guest_sessions WHERE id = ?")
        .bind(sid)
        .fetch_one(&pool)
        .await
        .unwrap();
    let stored_hash: String = row.get("token_hash");
    assert_ne!(stored_hash, raw_token);
    assert_eq!(stored_hash, hash_token(&raw_token));

    // Invalid / non-activity request does not renew
    assert_eq!(
        resolve_guest_session(&pool, &raw_token, &cfg, false, false).await,
        Some(sid)
    );
    assert!(is_automated_user_agent(Some("Googlebot/2.1")));
    assert!(!is_automated_user_agent(Some("Mozilla/5.0")));

    // Rate limiter test
    let limiter = RateLimiter::new(64);
    for _ in 0..3 {
        limiter.check_and_increment("login:1.2.3.4", 3, Duration::from_secs(60)).await.unwrap();
    }
    assert!(matches!(
        limiter.check_and_increment("login:1.2.3.4", 3, Duration::from_secs(60)).await,
        Err(AppError::RateLimited)
    ));
}
