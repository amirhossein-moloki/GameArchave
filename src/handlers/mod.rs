pub mod api;

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, DefaultBodyLimit, Request, State};
use axum::http::{header, HeaderMap, HeaderValue, Method, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, patch, post, put};
use axum::{Json, Router};
use axum_extra::extract::cookie::CookieJar;
use serde_json::json;
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::services::ServeDir;
use tower_http::set_header::SetResponseHeaderLayer;

use crate::auth::{
    build_auth_cookie, build_csrf_cookie, constant_time_eq, create_guest_session, generate_token,
    is_automated_user_agent, resolve_admin_session, resolve_guest_session, AuthAdmin,
    ADMIN_COOKIE_NAME, CSRF_COOKIE_NAME, GUEST_COOKIE_NAME,
};
use crate::error::{AppError, AppResult};
use crate::state::AppState;

pub fn extract_client_ip(
    peer: Option<ConnectInfo<SocketAddr>>,
    headers: &HeaderMap,
    trust_proxy: bool,
) -> String {
    let from_trusted_loopback = peer.is_some_and(|ConnectInfo(addr)| addr.ip().is_loopback());
    if trust_proxy && from_trusted_loopback {
        if let Some(xff) = headers.get("x-forwarded-for").and_then(|v| v.to_str().ok()) {
            if let Some(first) = xff.split(',').next().map(str::trim).filter(|s| !s.is_empty()) {
                return first.to_string();
            }
        }
        if let Some(xri) = headers.get("x-real-ip").and_then(|v| v.to_str().ok()) {
            let trimmed = xri.trim();
            if !trimmed.is_empty() {
                return trimmed.to_string();
            }
        }
    }
    peer.map(|ConnectInfo(addr)| addr.ip().to_string())
        .unwrap_or_else(|| "unknown".to_string())
}

async fn security_headers_middleware(req: Request, next: Next) -> Response {
    let mut resp = next.run(req).await;
    let headers = resp.headers_mut();
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(header::X_FRAME_OPTIONS, HeaderValue::from_static("DENY"));
    headers.insert(
        header::REFERRER_POLICY,
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    headers.insert(
        header::HeaderName::from_static("permissions-policy"),
        HeaderValue::from_static("camera=(), microphone=(), geolocation=()"),
    );
    headers.insert(
        header::CONTENT_SECURITY_POLICY,
        HeaderValue::from_static(
            "default-src 'self'; img-src 'self' data:; media-src 'self'; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://www.aparat.com; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
        ),
    );
    resp
}

pub fn ensure_csrf_cookie(jar: CookieJar, secure: bool) -> (CookieJar, String) {
    if let Some(c) = jar.get(CSRF_COOKIE_NAME) {
        let val = c.value().to_string();
        if !val.is_empty() {
            return (jar, val);
        }
    }
    let token = generate_token();
    let jar = jar.add(build_csrf_cookie(token.clone(), secure));
    (jar, token)
}

pub fn verify_guest_csrf(jar: &CookieJar, headers: &HeaderMap) -> AppResult<()> {
    let cookie_val = jar
        .get(CSRF_COOKIE_NAME)
        .map(|c| c.value())
        .unwrap_or_default();
    let header_val = headers
        .get("x-csrf-token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    if cookie_val.is_empty() || !constant_time_eq(cookie_val, header_val) {
        return Err(AppError::Forbidden);
    }
    Ok(())
}

/// Resolves or initializes an anonymous guest session on valid public activity.
pub async fn resolve_or_create_guest(
    state: &AppState,
    jar: CookieJar,
    headers: &HeaderMap,
    create_if_missing: bool,
    force_renew: bool,
) -> AppResult<(CookieJar, Option<i64>)> {
    let ua = headers.get("user-agent").and_then(|v| v.to_str().ok());
    let valid_activity = !is_automated_user_agent(ua);

    if let Some(raw) = jar.get(GUEST_COOKIE_NAME).map(|c| c.value().to_string()) {
        if let Some(sid) = resolve_guest_session(
            &state.pool,
            &raw,
            &state.config,
            valid_activity,
            force_renew,
        )
        .await
        {
            return Ok((jar, Some(sid)));
        }
    }

    if !create_if_missing || !valid_activity {
        return Ok((jar, None));
    }

    let (sid, raw_token) = create_guest_session(&state.pool, &state.config).await?;
    let cookie = build_auth_cookie(
        GUEST_COOKIE_NAME,
        raw_token,
        state.config.guest_session_days * 86_400,
        state.config.cookie_secure,
    );
    Ok((jar.add(cookie), Some(sid)))
}

pub async fn require_authenticated(state: &AppState, jar: &CookieJar) -> AppResult<AuthAdmin> {
    let raw = jar
        .get(ADMIN_COOKIE_NAME)
        .map(|c| c.value())
        .unwrap_or_default();
    resolve_admin_session(&state.pool, raw, &state.config)
        .await
        .ok_or(AppError::Unauthorized)
}

pub async fn require_platform_admin(state: &AppState, jar: &CookieJar) -> AppResult<AuthAdmin> {
    let auth = require_authenticated(state, jar).await?;
    auth.require_platform_admin()?;
    Ok(auth)
}

pub async fn require_super_admin(state: &AppState, jar: &CookieJar) -> AppResult<AuthAdmin> {
    let auth = require_authenticated(state, jar).await?;
    auth.require_super_admin()?;
    Ok(auth)
}

pub async fn require_store_owner(
    state: &AppState,
    jar: &CookieJar,
) -> AppResult<(AuthAdmin, i64)> {
    let auth = require_authenticated(state, jar).await?;
    let store_id = auth.require_store_owner()?;
    Ok((auth, store_id))
}

pub fn build_router(state: AppState) -> Router {
    let media_service = ServeDir::new(&state.config.uploads_dir);
    let upload_body_limit = state.config.max_video_bytes + 10 * 1024 * 1024;

    let mut router = Router::new()
        // Health & Public Platform
        .route("/api/health", get(api::health_check))
        .route("/api/store-requests", post(api::submit_store_request))
        .route("/api/taxonomies", get(api::public_taxonomies))
        .route("/api/plans", get(api::public_plans))
        // Public Storefront (multi-tenant)
        .route("/api/stores", get(api::list_public_stores))
        .route("/api/stores/:store/info", get(api::get_store_info))
        .route("/api/stores/:store/companies", get(api::list_store_companies))
        .route("/api/stores/:store/companies/:slug", get(api::get_store_company_detail))
        .route("/api/stores/:store/games", get(api::list_store_games))
        .route("/api/stores/:store/games/:slug", get(api::get_store_game_detail))
        .route(
            "/api/stores/:store/games/:id/like",
            post(api::like_store_game).delete(api::unlike_store_game),
        )
        .route("/api/stores/:store/favorites", get(api::list_store_favorites))
        // Auth & Password Recovery
        .route("/api/admin/login", post(api::admin_login))
        .route("/api/admin/logout", post(api::admin_logout))
        .route("/api/admin/me", get(api::admin_me))
        .route("/api/admin/change-password", post(api::change_password))
        .route("/api/auth/forgot-password", post(api::forgot_password))
        .route("/api/auth/reset-password", post(api::reset_password))
        .route("/api/auth/email-otp/request", post(api::email_otp_request))
        .route("/api/auth/email-otp/verify", post(api::email_otp_verify))
        // Store Owner Panel (/api/store/*)
        .route("/api/store/onboarding", post(api::store_onboarding))
        .route("/api/store/dashboard", get(api::store_dashboard))
        .route("/api/store/billing", get(api::store_billing))
        .route(
            "/api/store/billing/checkout",
            post(api::store_billing_checkout),
        )
        .route(
            "/api/store/billing/orders/:authority",
            get(api::store_billing_get_order),
        )
        .route("/api/store/billing/verify", post(api::store_billing_verify))
        .route("/api/store/games", get(api::store_owner_list_games))
        .route("/api/store/games/:game_id", put(api::store_owner_upsert_game))
        .route(
            "/api/store/customization",
            get(api::store_owner_get_customization).put(api::store_owner_update_customization),
        )
        .route(
            "/api/store/customization/banner",
            post(api::store_owner_upload_banner),
        )
        .route(
            "/api/store/customization/logo",
            post(api::store_owner_upload_logo),
        )
        .route(
            "/api/store/design-requests",
            get(api::store_owner_list_design_requests).post(api::store_owner_create_design_request),
        )
        // Platform Admin Panel (/api/admin/*)
        .route("/api/admin/dashboard", get(api::admin_dashboard))
        .route(
            "/api/admin/games",
            get(api::admin_list_games).post(api::admin_create_game),
        )
        .route(
            "/api/admin/games/:id",
            get(api::admin_get_game)
                .put(api::admin_update_game)
                .delete(api::delete_game),
        )
        .route("/api/admin/games/:id/media", post(api::upload_or_link_media))
        .route("/api/admin/games/:id/media/reorder", patch(api::reorder_media))
        .route("/api/admin/media/:id", delete(api::delete_media))
        .route("/api/admin/games/:id/status", post(api::set_game_status))
        .route("/api/admin/games/:id/featured", post(api::toggle_featured))
        // Taxonomies
        .route(
            "/api/admin/categories",
            get(api::admin_list_categories).post(api::admin_create_category),
        )
        .route("/api/admin/categories/:id", put(api::admin_update_category))
        .route(
            "/api/admin/age-ratings",
            get(api::admin_list_age_ratings).post(api::admin_create_age_rating),
        )
        .route("/api/admin/age-ratings/:id", put(api::admin_update_age_rating))
        .route(
            "/api/admin/game-modes",
            get(api::admin_list_game_modes).post(api::admin_create_game_mode),
        )
        .route("/api/admin/game-modes/:id", put(api::admin_update_game_mode))
        .route(
            "/api/admin/platforms",
            get(api::admin_list_platforms).post(api::admin_create_platform),
        )
        .route("/api/admin/platforms/:id", put(api::admin_update_platform))
        .route(
            "/api/admin/companies",
            get(api::admin_list_companies).post(api::admin_create_company),
        )
        .route("/api/admin/companies/:id", put(api::admin_update_company))
        // Stores, Billing & Plans
        .route(
            "/api/admin/stores",
            get(api::admin_list_stores).post(api::admin_create_store),
        )
        .route("/api/admin/stores/:id/renew", post(api::admin_renew_store))
        .route(
            "/api/admin/stores/:id/status",
            patch(api::admin_update_store_status),
        )
        .route("/api/admin/stores/:id/billing", get(api::admin_store_billing))
        .route(
            "/api/admin/plans",
            get(api::admin_list_plans).post(api::admin_create_plan),
        )
        .route("/api/admin/plans/:id", put(api::admin_update_plan))
        // Requests, Admins, Activity & Settings
        .route("/api/admin/store-requests", get(api::admin_list_store_requests))
        .route(
            "/api/admin/store-requests/:id",
            patch(api::admin_review_store_request),
        )
        .route(
            "/api/admin/design-requests",
            get(api::admin_list_design_requests),
        )
        .route(
            "/api/admin/design-requests/:id",
            patch(api::admin_review_design_request),
        )
        .route(
            "/api/admin/admins",
            get(api::admin_list_admins).post(api::admin_create_admin),
        )
        .route("/api/admin/admins/:id", put(api::admin_update_admin))
        .route("/api/admin/activity", get(api::admin_activity_logs))
        .route(
            "/api/admin/settings",
            get(api::admin_get_settings).put(api::admin_update_settings),
        )
        // Media serving with nosniff header
        .nest_service(
            "/media",
            axum::Router::new()
                .fallback_service(media_service)
                .layer(SetResponseHeaderLayer::overriding(
                    header::X_CONTENT_TYPE_OPTIONS,
                    HeaderValue::from_static("nosniff"),
                )),
        )
        .layer(DefaultBodyLimit::max(upload_body_limit))
        .layer(middleware::from_fn_with_state(
            state.clone(),
            ai_api_key_middleware,
        ))
        .layer(middleware::from_fn(security_headers_middleware))
        .fallback(fallback_not_found);

    if let Some(origin) = &state.config.cors_allow_origin {
        if let Ok(origin_val) = HeaderValue::from_str(origin) {
            let cors = CorsLayer::new()
                .allow_origin(AllowOrigin::exact(origin_val))
                .allow_methods([
                    Method::GET,
                    Method::POST,
                    Method::PUT,
                    Method::PATCH,
                    Method::DELETE,
                    Method::OPTIONS,
                ])
                .allow_headers([
                    header::CONTENT_TYPE,
                    header::AUTHORIZATION,
                    header::HeaderName::from_static("x-csrf-token"),
                    header::HeaderName::from_static("x-api-key"),
                ])
                .allow_credentials(true);
            router = router.layer(cors);
        }
    }

    router.with_state(state)
}

/// Optional machine/AI agent authentication via `X-API-Key` or `Authorization: Bearer`.
/// Disabled unless `AI_API_KEY` is configured with length >= 24.
/// Maps to an active `super_admin` session row (hashed token) so all existing handlers
/// and audit logs work identically without modifying browser cookie/CSRF auth.
async fn ai_api_key_middleware(
    State(state): State<AppState>,
    mut req: Request,
    next: Next,
) -> Response {
    let provided = req
        .headers()
        .get("x-api-key")
        .and_then(|v| v.to_str().ok())
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .or_else(|| {
            req.headers()
                .get(header::AUTHORIZATION)
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.strip_prefix("Bearer ").or_else(|| s.strip_prefix("bearer ")))
                .map(|s| s.trim())
                .filter(|s| !s.is_empty())
        })
        .map(|s| s.to_string());

    let Some(provided_key) = provided else {
        return next.run(req).await;
    };

    let configured = &state.config.ai_api_key;
    if configured.len() < 24 || !crate::auth::constant_time_eq(&provided_key, configured) {
        return (
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Invalid API Key" })),
        )
            .into_response();
    }

    let token_hash = crate::auth::hash_token(configured);
    let admin_id: Option<i64> = sqlx::query_scalar(
        r#"
        SELECT a.id FROM administrators a
        JOIN roles r ON r.id = a.role_id
        WHERE r.code = 'super_admin' AND a.is_active = TRUE
        ORDER BY a.id ASC LIMIT 1
        "#,
    )
    .fetch_optional(&state.pool)
    .await
    .ok()
    .flatten();

    if let Some(admin_id) = admin_id {
        let csrf = "api-key-csrf";
        let _ = sqlx::query(
            r#"
            INSERT INTO admin_sessions (admin_id, token_hash, csrf_token, created_at, last_active_at, expires_at)
            VALUES ($1, $2, $3, NOW(), NOW(), NOW() + INTERVAL '365 days')
            ON CONFLICT (token_hash) DO UPDATE
            SET last_active_at = NOW(), expires_at = NOW() + INTERVAL '365 days', csrf_token = EXCLUDED.csrf_token
            "#,
        )
        .bind(admin_id)
        .bind(&token_hash)
        .bind(csrf)
        .execute(&state.pool)
        .await;

        let cookie_val = format!("{}={}", crate::auth::ADMIN_COOKIE_NAME, configured);
        if let Ok(hv) = HeaderValue::from_str(&cookie_val) {
            req.headers_mut().insert(header::COOKIE, hv);
        }
        req.headers_mut().insert(
            header::HeaderName::from_static("x-csrf-token"),
            HeaderValue::from_static(csrf),
        );
    }

    next.run(req).await
}

async fn fallback_not_found() -> (StatusCode, Json<serde_json::Value>) {
    (
        StatusCode::NOT_FOUND,
        Json(json!({ "error": "Not Found" })),
    )
}
