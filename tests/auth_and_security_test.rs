mod common;

use axum::body::Body;
use axum::http::{header, Request, StatusCode};
use http_body_util::BodyExt;
use phonepro::auth::{hash_password, verify_password};
use phonepro::error::AppError;
use phonepro::models::RoleCode;
use phonepro::services::{admin, email_otp, store};
use tower::ServiceExt;

#[tokio::test]
async fn test_password_hashing_and_strength() {
    assert!(hash_password("short").is_err());
    let hash = hash_password("StrongPass123!").expect("valid password");
    assert!(verify_password("StrongPass123!", &hash));
    assert!(!verify_password("WrongPass123!", &hash));
}

#[tokio::test]
async fn test_tenant_isolation_and_rbac() {
    let h = common::setup_test_harness().await;
    admin::ensure_initial_super_admin(&h.pool, &h.config)
        .await
        .unwrap();

    let (super_auth, super_tok) =
        admin::login_admin(&h.pool, &h.config, "superadmin", "SuperAdmin123!")
            .await
            .unwrap();

    let plans = store::list_plans(&h.pool, true).await.unwrap();
    let pro_id = plans.iter().find(|p| p.code == "pro").unwrap().id;

    let store_a = store::create_store(
        &h.pool,
        &super_auth,
        store::CreateStoreInput {
            slug: "store-alpha".to_string(),
            name_fa: "فروشگاه آلفا".to_string(),
            name_en: "Store Alpha".to_string(),
            plan_id: pro_id,
            owner_email: "alpha@store.local".to_string(),
            owner_password: "AlphaOwner123!".to_string(),
            owner_username: None,
            payment_method: "manual".to_string(),
            reference_code: "TX-A".to_string(),
            note: "".to_string(),
        },
    )
    .await
    .unwrap();

    let store_b = store::create_store(
        &h.pool,
        &super_auth,
        store::CreateStoreInput {
            slug: "store-beta".to_string(),
            name_fa: "فروشگاه بتا".to_string(),
            name_en: "Store Beta".to_string(),
            plan_id: pro_id,
            owner_email: "beta@store.local".to_string(),
            owner_password: "BetaOwner123!".to_string(),
            owner_username: None,
            payment_method: "manual".to_string(),
            reference_code: "TX-B".to_string(),
            note: "".to_string(),
        },
    )
    .await
    .unwrap();

    // Store owner logs in via email
    let (owner_a_auth, owner_a_tok) =
        admin::login_admin(&h.pool, &h.config, "alpha@store.local", "AlphaOwner123!")
            .await
            .unwrap();
    assert_eq!(owner_a_auth.role, RoleCode::StoreOwner);
    assert_eq!(owner_a_auth.store_id, Some(store_a.id));

    // 1. Store Owner A cannot access Platform Admin routes (/api/admin/stores) -> 403
    let req = Request::builder()
        .method("GET")
        .uri("/api/admin/stores")
        .header(header::COOKIE, format!("phonepro_admin={owner_a_tok}"))
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::FORBIDDEN);

    // 2. Platform Admin cannot access Store Owner routes (/api/store/dashboard) -> 403
    let req = Request::builder()
        .method("GET")
        .uri("/api/store/dashboard")
        .header(header::COOKIE, format!("phonepro_admin={super_tok}"))
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::FORBIDDEN);

    // 3. Store Owner A's /api/store/dashboard always returns Store A (never Store B)
    let req = Request::builder()
        .method("GET")
        .uri("/api/store/dashboard?store_id=99999")
        .header(header::COOKIE, format!("phonepro_admin={owner_a_tok}"))
        .body(Body::empty())
        .unwrap();
    let resp = h.router.clone().oneshot(req).await.unwrap();
    assert_eq!(resp.status(), StatusCode::OK);
    let body = resp.into_body().collect().await.unwrap().to_bytes();
    let v: serde_json::Value = serde_json::from_slice(&body).unwrap();
    assert_eq!(v["store"]["id"], store_a.id);
    assert_ne!(v["store"]["id"], store_b.id);
}

#[tokio::test]
async fn test_email_hmac_otp_lockout_single_use_and_session_invalidation() {
    let h = common::setup_test_harness().await;
    admin::ensure_initial_super_admin(&h.pool, &h.config)
        .await
        .unwrap();

    // Active session before reset
    let (auth_before, raw_tok_before) =
        admin::login_admin(&h.pool, &h.config, "superadmin", "SuperAdmin123!")
            .await
            .unwrap();
    assert!(phonepro::auth::resolve_admin_session(&h.pool, &raw_tok_before, &h.config)
        .await
        .is_some());

    // Non-existent email returns generic 200 OK without sending email
    let res_unknown = email_otp::request_password_reset_otp(
        &h.pool,
        &h.config,
        h.email_sender.as_ref(),
        "nobody@example.com",
    )
    .await
    .unwrap();
    assert!(res_unknown.is_none());
    assert!(h.email_sender.sent_emails().await.is_empty());

    // Real email sends 6-digit OTP
    let otp = email_otp::request_password_reset_otp(
        &h.pool,
        &h.config,
        h.email_sender.as_ref(),
        "superadmin@phonepro.local",
    )
    .await
    .unwrap()
    .expect("OTP generated");
    assert_eq!(otp.len(), 6);
    assert_eq!(h.email_sender.sent_emails().await.len(), 1);

    // 5 wrong attempts lock out the OTP
    for _ in 0..5 {
        let err = email_otp::verify_and_reset_password(
            &h.pool,
            &h.config,
            "superadmin@phonepro.local",
            "000000",
            "NewStrongPass123!",
        )
        .await;
        assert!(matches!(err, Err(AppError::Validation(_))));
    }

    // Even the real OTP is now locked out
    let locked = email_otp::verify_and_reset_password(
        &h.pool,
        &h.config,
        "superadmin@phonepro.local",
        &otp,
        "NewStrongPass123!",
    )
    .await;
    assert!(matches!(locked, Err(AppError::Validation(_))));

    // Clear cooldown for a fresh OTP in test
    sqlx::query("DELETE FROM password_reset_otps WHERE administrator_id = $1")
        .bind(auth_before.admin_id)
        .execute(&h.pool)
        .await
        .unwrap();

    let otp2 = email_otp::request_password_reset_otp(
        &h.pool,
        &h.config,
        h.email_sender.as_ref(),
        "superadmin@phonepro.local",
    )
    .await
    .unwrap()
    .expect("OTP2 generated");

    // Valid OTP resets password and invalidates all existing sessions
    email_otp::verify_and_reset_password(
        &h.pool,
        &h.config,
        "superadmin@phonepro.local",
        &otp2,
        "ResetStrongPass99!",
    )
    .await
    .unwrap();

    assert!(phonepro::auth::resolve_admin_session(&h.pool, &raw_tok_before, &h.config)
        .await
        .is_none());

    // Single-use: reusing otp2 fails
    let reuse = email_otp::verify_and_reset_password(
        &h.pool,
        &h.config,
        "superadmin@phonepro.local",
        &otp2,
        "AnotherPass123!",
    )
    .await;
    assert!(reuse.is_err());

    // New password works
    let (auth_after, _) =
        admin::login_admin(&h.pool, &h.config, "superadmin", "ResetStrongPass99!")
            .await
            .unwrap();
    assert_eq!(auth_after.admin_id, auth_before.admin_id);
}
