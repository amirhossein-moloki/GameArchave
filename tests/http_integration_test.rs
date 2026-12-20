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
async fn test_ssr_routes_locales_api_likes_and_rbac() {
    let (_dir, app, game_id, editor_token) = setup_app().await;

    // 1. Root redirects to /fa/
    let res = app
        .clone()
        .oneshot(Request::builder().uri("/").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::TEMPORARY_REDIRECT);
    assert_eq!(res.headers().get(header::LOCATION).unwrap(), "/fa/");

    // 2. /fa/ renders RTL HTML, sets CSRF cookie, and includes strict security headers
    let res = app
        .clone()
        .oneshot(Request::builder().uri("/fa/").body(Body::empty()).unwrap())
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
    let set_cookies: Vec<String> = res
        .headers()
        .get_all(header::SET_COOKIE)
        .iter()
        .map(|v| v.to_str().unwrap().to_string())
        .collect();
    let csrf_cookie = set_cookies
        .iter()
        .find(|c| c.starts_with("phonepro_csrf="))
        .unwrap()
        .split(';')
        .next()
        .unwrap()
        .strip_prefix("phonepro_csrf=")
        .unwrap()
        .to_string();

    let body = res.into_body().collect().await.unwrap().to_bytes();
    let html = String::from_utf8_lossy(&body);
    assert!(html.contains("dir=\"rtl\""));
    assert!(html.contains("مرد عنکبوتی ۲"));
    assert!(!html.contains("onclick="));

    // 3. /en/games renders LTR HTML
    let res = app
        .clone()
        .oneshot(Request::builder().uri("/en/games?platform=ps5").body(Body::empty()).unwrap())
        .await
        .unwrap();
    assert_eq!(res.status(), StatusCode::OK);
    let body = res.into_body().collect().await.unwrap().to_bytes();
    let html = String::from_utf8_lossy(&body);
    assert!(html.contains("dir=\"ltr\""));
    assert!(html.contains("Marvel&#x27;s Spider-Man 2") || html.contains("Marvel's Spider-Man 2"));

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

    // 5. Like API succeeds with CSRF cookie + header and returns guest session cookie
    let res_like = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(format!("/api/games/{game_id}/like"))
                .header(header::COOKIE, format!("phonepro_csrf={csrf_cookie}"))
                .header("X-CSRF-Token", &csrf_cookie)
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

    // 7. Regular Admin is forbidden from /admin/admins and /admin/activity (Super Admin only)
    let res_admins = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/admin/admins")
                .header(header::COOKIE, format!("phonepro_admin={editor_token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res_admins.status(), StatusCode::FORBIDDEN);

    let res_activity = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/admin/activity")
                .header(header::COOKIE, format!("phonepro_admin={editor_token}"))
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();
    assert_eq!(res_activity.status(), StatusCode::FORBIDDEN);
}
