use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use http_body_util::BodyExt;
use phonepro::auth::RateLimiter;
use phonepro::cache::TtlCache;
use phonepro::config::AppConfig;
use phonepro::db;
use phonepro::handlers::build_router;
use phonepro::models::{GameStatus, RoleCode};
use phonepro::services::{admin, game, taxonomy};
use phonepro::state::AppState;
use tempfile::tempdir;
use tower::ServiceExt;

async fn setup_app() -> (tempfile::TempDir, axum::Router, i64, String) {
    let dir = tempdir().unwrap();
    let db_path = dir.path().join("http_test.db");
    let url = format!("sqlite://{}", db_path.display());
    let mut cfg = AppConfig::from_env();
    cfg.uploads_dir = dir.path().join("uploads");
    cfg.initial_super_admin_user = Some("super".to_string());
    cfg.initial_super_admin_password = Some("SuperPass12345".to_string());

    let pool = db::init_pool(&url, 3).await.unwrap();
    let cache = TtlCache::new(60, 64);
    admin::ensure_initial_super_admin(&pool, &cfg).await.unwrap();

    let (super_auth, _) = admin::login_admin(&pool, &cfg, "super", "SuperPass12345")
        .await
        .unwrap();

    let platforms = taxonomy::list_platforms(&pool, &cache, true).await.unwrap();
    let ps5_id = platforms.iter().find(|p| p.code == "ps5").unwrap().id;
    let cat_id = taxonomy::create_category(
        &pool, &cache, &super_auth, "action", "اکشن", "توضیح", "Action", "Desc", None, 1, true,
    ).await.unwrap();

    let game_id = game::create_game(
        &pool,
        &super_auth,
        game::GameWriteInput {
            slug: "spider-man-2".to_string(),
            title_fa: "مرد عنکبوتی ۲".to_string(),
            description_fa: "بازی اکشن انحصاری PS5".to_string(),
            title_en: "Marvel's Spider-Man 2".to_string(),
            description_en: "PS5 exclusive action game".to_string(),
            ps4_cover_path: None,
            ps5_cover_path: Some("covers/sm2.jpg".to_string()),
            age_rating_id: None,
            release_date: Some("2023-10-20".to_string()),
            status: GameStatus::Published,
            is_featured: true,
            platform_ids: vec![ps5_id],
            category_ids: vec![cat_id],
            game_mode_ids: vec![],
        },
    )
    .await
    .unwrap();

    // Also create a regular admin token for RBAC HTTP check
    admin::create_admin(&pool, &super_auth, "editor", "EditorPass12345", RoleCode::Admin)
        .await
        .unwrap();
    let (_, editor_token) = admin::login_admin(&pool, &cfg, "editor", "EditorPass12345")
        .await
        .unwrap();

    let state = AppState {
        pool,
        cache,
        rate_limiter: RateLimiter::new(256),
        config: cfg,
    };
    (dir, build_router(state), game_id, editor_token)
}

#[tokio::test]
async fn test_api_routes_locales_likes_and_rbac() {
    let (_dir, app, game_id, editor_token) = setup_app().await;

    // 1. Removed SSR routes return 404 Not Found
    let res_root = app
        .clone()
        .oneshot(Request::builder().uri("/").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res_root.status(), StatusCode::NOT_FOUND);

    // 2. /api/games?lang=fa returns localized FA JSON and includes strict security headers
    let res = app
        .clone()
        .oneshot(Request::builder().uri("/api/games?lang=fa").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    assert_eq!(res.headers().get("x-frame-options").unwrap(), "DENY");
    assert_eq!(res.headers().get("x-content-type-options").unwrap(), "nosniff");
    assert!(res
        .headers()
        .get("content-security-policy")
        .unwrap()
        .to_str()
        .unwrap()
        .contains("script-src 'self'"));

    let body = res.into_body().collect().await.unwrap().to_bytes();
    let json_fa = String::from_utf8_lossy(&body);
    assert!(json_fa.contains("مرد عنکبوتی ۲"));

    // 3. /api/games?lang=en&platform=ps5 returns localized EN JSON
    let res = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/games?lang=en&platform=ps5")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = res.into_body().collect().await.unwrap().to_bytes();
    let json_en = String::from_utf8_lossy(&body);
    assert!(json_en.contains("Marvel's Spider-Man 2"));

    // 3b. /api/games/{slug}?lang=en returns full GameDetail + related games, unknown slug returns 404
    let res_detail = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/games/spider-man-2?lang=en")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res_detail.status(), StatusCode::OK);
    let detail_bytes = res_detail.into_body().collect().await.unwrap().to_bytes();
    let detail_json = String::from_utf8_lossy(&detail_bytes);
    assert!(detail_json.contains("spider-man-2"));
    assert!(detail_json.contains("\"images\""));
    assert!(detail_json.contains("\"videos\""));

    let res_missing = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/games/does-not-exist?lang=en")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res_missing.status(), StatusCode::NOT_FOUND);

    // 4. Like API requires CSRF token
    let res_no_csrf = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/games/{game_id}/like"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res_no_csrf.status(), StatusCode::FORBIDDEN);

    // 5. Like API succeeds with matching CSRF cookie + header and returns guest session cookie
    let csrf_cookie = "test-csrf-token-value";
    let res_like = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/games/{game_id}/like"))
                .header(header::COOKIE, format!("phonepro_csrf={csrf_cookie}"))
                .header("X-CSRF-Token", csrf_cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res_like.status(), StatusCode::OK);
    let guest_cookie = res_like
        .headers()
        .get_all(header::SET_COOKIE)
        .iter()
        .map(|v| v.to_str().unwrap().to_string())
        .find(|c| c.starts_with("phonepro_guest="))
        .unwrap()
        .split(';')
        .next()
        .unwrap()
        .to_string();

    // 6. Favorites API returns the liked game for that guest session
    let res_fav = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/api/favorites?lang=en")
                .header(header::COOKIE, &guest_cookie)
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res_fav.status(), StatusCode::OK);
    let fav_bytes = res_fav.into_body().collect().await.unwrap().to_bytes();
    let fav_json = String::from_utf8_lossy(&fav_bytes);
    assert!(fav_json.contains("spider-man-2"));

    // 7. Regular Admin is forbidden from Super Admin delete endpoint
    let res_delete = app
        .clone()
        .oneshot(
            Request::builder()
                .method("DELETE")
                .uri(format!("/api/admin/games/{game_id}"))
                .header(header::COOKIE, format!("phonepro_admin={editor_token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res_delete.status(), StatusCode::FORBIDDEN);
}
