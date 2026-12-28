mod common;

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use chrono::{DateTime, Utc};
use http_body_util::BodyExt;
use phonepro::models::GameStatus;
use phonepro::services::{admin, game, store, taxonomy};
use tower::ServiceExt;

#[tokio::test]
async fn test_health_and_store_requests_flow() {
    let h = common::setup_test_harness().await;
    admin::ensure_initial_super_admin(&h.pool, &h.config)
        .await
        .unwrap();
    let (super_auth, super_tok) =
        admin::login_admin(&h.pool, &h.config, "superadmin", "SuperAdmin123!")
            .await
            .unwrap();

    // 1. Health check
    let req = Request::builder()
        .method("GET")
        .uri("/api/health")
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = resp.into_body().collect().await.unwrap().to_bytes();
    let v: serde_json::Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(v["postgres"], true);
    assert_eq!(v["redis"], true);

    // 2. Public store registration request
    let req = Request::builder()
        .method("POST")
        .uri("/api/store-requests")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            serde_json::json!({
                "store_name": "گیم کلاب پارس",
                "owner_name": "علی رضایی",
                "phone": "09120001122",
                "email": "ali@parsclub.ir",
                "city": "تهران",
                "note": "Interested in Pro plan"
            })
            .to_string(),
        ))
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);
    let body = resp.into_body().collect().await.unwrap().to_bytes();
    let created: serde_json::Value = serde_json::from_slice(&body).unwrap();
    let req_id = created["id"].as_i64().unwrap();
    assert_eq!(created["status"], "pending");

    // 3. Admin approves store request
    let req = Request::builder()
        .method("PATCH")
        .uri(format!("/api/admin/store-requests/{req_id}"))
        .header(header::COOKIE, format!("phonepro_admin={super_tok}"))
        .header("x-csrf-token", &super_auth.csrf_token)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(r#"{"status":"approved"}"#))
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = resp.into_body().collect().await.unwrap().to_bytes();
    let approved: serde_json::Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(approved["status"], "approved");
}

#[tokio::test]
async fn test_concurrent_and_idempotent_subscription_renewals() {
    let h = common::setup_test_harness().await;
    admin::ensure_initial_super_admin(&h.pool, &h.config)
        .await
        .unwrap();
    let (super_auth, _) =
        admin::login_admin(&h.pool, &h.config, "superadmin", "SuperAdmin123!")
            .await
            .unwrap();

    let plans = store::list_plans(&h.pool, true).await.unwrap();
    let basic_plan = plans.iter().find(|p| p.code == "basic").unwrap();

    let st = store::create_store(
        &h.pool,
        &super_auth,
        store::CreateStoreInput {
            slug: "renew-test-store".to_string(),
            name_fa: "فروشگاه تمدید".to_string(),
            name_en: "Renew Test Store".to_string(),
            plan_id: basic_plan.id,
            owner_email: "owner@renew.local".to_string(),
            owner_password: "OwnerPass123!".to_string(),
            owner_username: None,
            payment_method: "manual".to_string(),
            reference_code: "INIT-1".to_string(),
            note: "".to_string(),
        },
    )
    .await
    .unwrap();

    let initial_exp = DateTime::parse_from_rfc3339(st.subscription_expires_at.as_deref().unwrap())
        .unwrap()
        .with_timezone(&Utc);

    // Concurrent renewals with same idempotency_key must apply only once
    let (r1, r2) = tokio::join!(
        store::renew_store_subscription(
            &h.pool,
            &h.redis,
            &super_auth,
            st.id,
            store::RenewStoreInput {
                plan_id: basic_plan.id,
                idempotency_key: "idem-concurrent-1".to_string(),
                amount_toman: None,
                duration_days: None,
                payment_method: "card".to_string(),
                reference_code: "REF-1".to_string(),
                note: "Concurrent test".to_string(),
            },
        ),
        store::renew_store_subscription(
            &h.pool,
            &h.redis,
            &super_auth,
            st.id,
            store::RenewStoreInput {
                plan_id: basic_plan.id,
                idempotency_key: "idem-concurrent-1".to_string(),
                amount_toman: None,
                duration_days: None,
                payment_method: "card".to_string(),
                reference_code: "REF-1".to_string(),
                note: "Concurrent test".to_string(),
            },
        ),
    );
    assert!(r1.is_ok());
    assert!(r2.is_ok());

    let updated = store::get_store_by_id(&h.pool, st.id).await.unwrap();
    let updated_exp =
        DateTime::parse_from_rfc3339(updated.subscription_expires_at.as_deref().unwrap())
            .unwrap()
            .with_timezone(&Utc);
    let diff_days = (updated_exp - initial_exp).num_days();
    assert_eq!(diff_days, basic_plan.duration_days as i64);

    let (payments, history) = store::get_store_billing(&h.pool, st.id).await.unwrap();
    // 1 initial + 1 renewal = 2
    assert_eq!(payments.len(), 2);
    assert_eq!(history.len(), 2);
}

#[tokio::test]
async fn test_expired_store_readonly_panel_vs_blocked_storefront() {
    let h = common::setup_test_harness().await;
    admin::ensure_initial_super_admin(&h.pool, &h.config)
        .await
        .unwrap();
    let (super_auth, _) =
        admin::login_admin(&h.pool, &h.config, "superadmin", "SuperAdmin123!")
            .await
            .unwrap();

    let plans = store::list_plans(&h.pool, true).await.unwrap();
    let pro_plan = plans.iter().find(|p| p.code == "pro").unwrap();

    let st = store::create_store(
        &h.pool,
        &super_auth,
        store::CreateStoreInput {
            slug: "expired-store".to_string(),
            name_fa: "فروشگاه منقضی".to_string(),
            name_en: "Expired Store".to_string(),
            plan_id: pro_plan.id,
            owner_email: "owner@expired.local".to_string(),
            owner_password: "OwnerPass123!".to_string(),
            owner_username: None,
            payment_method: "manual".to_string(),
            reference_code: "TX-EXP".to_string(),
            note: "".to_string(),
        },
    )
    .await
    .unwrap();

    // Expire the store in DB
    sqlx::query(
        "UPDATE stores SET subscription_status = 'expired', subscription_expires_at = NOW() - INTERVAL '1 day' WHERE id = $1",
    )
    .bind(st.id)
    .execute(&h.pool)
    .await
    .unwrap();
    h.redis.invalidate_prefix("store:public:expired-store").await;

    // 1. Public storefront is blocked (503)
    let req = Request::builder()
        .method("GET")
        .uri("/api/stores/expired-store/info")
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::SERVICE_UNAVAILABLE);

    // 2. Store Owner can still read dashboard & billing (200 OK)
    let (owner_auth, owner_tok) =
        admin::login_admin(&h.pool, &h.config, "owner@expired.local", "OwnerPass123!")
            .await
            .unwrap();

    let req = Request::builder()
        .method("GET")
        .uri("/api/store/dashboard")
        .header(header::COOKIE, format!("phonepro_admin={owner_tok}"))
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    let req = Request::builder()
        .method("GET")
        .uri("/api/store/billing")
        .header(header::COOKIE, format!("phonepro_admin={owner_tok}"))
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    // 3. Store Owner writes are blocked (403 Forbidden)
    let req = Request::builder()
        .method("PUT")
        .uri("/api/store/customization")
        .header(header::COOKIE, format!("phonepro_admin={owner_tok}"))
        .header("x-csrf-token", &owner_auth.csrf_token)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(r##"{"primary_color":"#112233"}"##))
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn test_plan_gated_customization_design_requests_and_scoped_likes() {
    let h = common::setup_test_harness().await;
    admin::ensure_initial_super_admin(&h.pool, &h.config)
        .await
        .unwrap();
    let (super_auth, super_tok) =
        admin::login_admin(&h.pool, &h.config, "superadmin", "SuperAdmin123!")
            .await
            .unwrap();

    let plans = store::list_plans(&h.pool, true).await.unwrap();
    let basic_plan = plans.iter().find(|p| p.code == "basic").unwrap();
    let ent_plan = plans.iter().find(|p| p.code == "enterprise").unwrap();

    let basic_store = store::create_store(
        &h.pool,
        &super_auth,
        store::CreateStoreInput {
            slug: "basic-shop".to_string(),
            name_fa: "شاپ پایه".to_string(),
            name_en: "Basic Shop".to_string(),
            plan_id: basic_plan.id,
            owner_email: "basic@shop.local".to_string(),
            owner_password: "OwnerPass123!".to_string(),
            owner_username: None,
            payment_method: "manual".to_string(),
            reference_code: "B1".to_string(),
            note: "".to_string(),
        },
    )
    .await
    .unwrap();

    let ent_store = store::create_store(
        &h.pool,
        &super_auth,
        store::CreateStoreInput {
            slug: "ent-shop".to_string(),
            name_fa: "شاپ اختصاصی".to_string(),
            name_en: "Enterprise Shop".to_string(),
            plan_id: ent_plan.id,
            owner_email: "ent@shop.local".to_string(),
            owner_password: "OwnerPass123!".to_string(),
            owner_username: None,
            payment_method: "manual".to_string(),
            reference_code: "E1".to_string(),
            note: "".to_string(),
        },
    )
    .await
    .unwrap();

    let (basic_auth, basic_tok) =
        admin::login_admin(&h.pool, &h.config, "basic@shop.local", "OwnerPass123!")
            .await
            .unwrap();
    let (ent_auth, ent_tok) =
        admin::login_admin(&h.pool, &h.config, "ent@shop.local", "OwnerPass123!")
            .await
            .unwrap();

    // Basic plan cannot set theme colors -> 403
    let req = Request::builder()
        .method("PUT")
        .uri("/api/store/customization")
        .header(header::COOKIE, format!("phonepro_admin={basic_tok}"))
        .header("x-csrf-token", &basic_auth.csrf_token)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(r##"{"primary_color":"#112233"}"##))
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::FORBIDDEN);

    // Enterprise plan can set valid hex color & allowlisted sections -> 200
    let req = Request::builder()
        .method("PUT")
        .uri("/api/store/customization")
        .header(header::COOKIE, format!("phonepro_admin={ent_tok}"))
        .header("x-csrf-token", &ent_auth.csrf_token)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            r##"{"primary_color":"#ff5500","section_config":["hero","catalog"]}"##,
        ))
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    // Enterprise plan rejects invalid hex color -> 400
    let req = Request::builder()
        .method("PUT")
        .uri("/api/store/customization")
        .header(header::COOKIE, format!("phonepro_admin={ent_tok}"))
        .header("x-csrf-token", &ent_auth.csrf_token)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(r##"{"primary_color":"not-a-hex"}"##))
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);

    // Enterprise plan can submit custom design request; Basic cannot
    let req = Request::builder()
        .method("POST")
        .uri("/api/store/design-requests")
        .header(header::COOKIE, format!("phonepro_admin={basic_tok}"))
        .header("x-csrf-token", &basic_auth.csrf_token)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            r#"{"title":"Need custom hero","description":"Custom layout please"}"#,
        ))
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::FORBIDDEN);

    let req = Request::builder()
        .method("POST")
        .uri("/api/store/design-requests")
        .header(header::COOKIE, format!("phonepro_admin={ent_tok}"))
        .header("x-csrf-token", &ent_auth.csrf_token)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            r#"{"title":"VIP Hero","description":"Neon PS5 theme"}"#,
        ))
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::CREATED);
    let body = resp.into_body().collect().await.unwrap().to_bytes();
    let dr: serde_json::Value = serde_json::from_slice(&body).unwrap();
    let dr_id = dr["id"].as_i64().unwrap();

    // Platform Admin reviews design request -> approved
    let req = Request::builder()
        .method("PATCH")
        .uri(format!("/api/admin/design-requests/{dr_id}"))
        .header(header::COOKIE, format!("phonepro_admin={super_tok}"))
        .header("x-csrf-token", &super_auth.csrf_token)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(
            r#"{"status":"approved","admin_note":"Scheduled for implementation"}"#,
        ))
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);

    // Store-scoped guest likes isolation
    let platforms = taxonomy::list_platforms(&h.pool, &h.redis, true)
        .await
        .unwrap();
    let ps5_id = platforms.iter().find(|p| p.code == "ps5").unwrap().id;
    let game_id = game::create_game(
        &h.pool,
        &super_auth,
        game::GameWriteInput {
            slug: "spider-man-2".to_string(),
            title_fa: "مرد عنکبوتی ۲".to_string(),
            description_fa: "توضیح".to_string(),
            title_en: "Spider-Man 2".to_string(),
            description_en: "Desc".to_string(),
            ps4_cover_path: None,
            ps5_cover_path: Some("covers/sm2.png".to_string()),
            age_rating_id: None,
            company_id: None,
            release_date: None,
            status: GameStatus::Published,
            is_featured: true,
            platform_ids: vec![ps5_id],
            category_ids: vec![],
            game_mode_ids: vec![],
        },
    )
    .await
    .unwrap();

    store::upsert_store_game(&h.pool, &super_auth, basic_store.id, game_id, true, false, true)
        .await
        .unwrap();
    store::upsert_store_game(&h.pool, &super_auth, ent_store.id, game_id, true, false, true)
        .await
        .unwrap();

    // Get CSRF cookie from basic-shop info
    let req = Request::builder()
        .method("GET")
        .uri("/api/stores/basic-shop/info")
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = resp.into_body().collect().await.unwrap().to_bytes();
    let info_v: serde_json::Value = serde_json::from_slice(&body).unwrap();
    let csrf = info_v["csrf_token"].as_str().unwrap().to_string();

    // Like game on basic-shop
    let req = Request::builder()
        .method("POST")
        .uri(format!("/api/stores/basic-shop/games/{game_id}/like"))
        .header(header::COOKIE, format!("phonepro_csrf={csrf}"))
        .header("x-csrf-token", &csrf)
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let guest_cookie = resp
        .headers()
        .get_all(header::SET_COOKIE)
        .iter()
        .find_map(|v| {
            let s = v.to_str().ok()?;
            s.starts_with("phonepro_guest=").then(|| s.split(';').next().unwrap().to_string())
        })
        .expect("guest cookie");

    // basic-shop favorites has 1 item, ent-shop favorites has 0 items
    let req = Request::builder()
        .method("GET")
        .uri("/api/stores/basic-shop/favorites")
        .header(header::COOKIE, &guest_cookie)
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    let body = resp.into_body().collect().await.unwrap().to_bytes();
    let fav_basic: Vec<serde_json::Value> = serde_json::from_slice(&body).unwrap();
    assert_eq!(fav_basic.len(), 1);

    let req = Request::builder()
        .method("GET")
        .uri("/api/stores/ent-shop/favorites")
        .header(header::COOKIE, &guest_cookie)
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    let body = resp.into_body().collect().await.unwrap().to_bytes();
    let fav_ent: Vec<serde_json::Value> = serde_json::from_slice(&body).unwrap();
    assert_eq!(fav_ent.len(), 0);
}
