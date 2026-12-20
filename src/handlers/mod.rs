pub mod admin;
pub mod api;
pub mod public;

use std::net::SocketAddr;

use askama::Template;
use axum::extract::{ConnectInfo, DefaultBodyLimit, Request};
use axum::http::{HeaderMap, HeaderValue, StatusCode};
use axum::middleware::{self, Next};
use axum::response::{Html, IntoResponse, Response};
use axum::routing::{delete, get, patch, post};
use axum::Router;
use axum_extra::extract::cookie::CookieJar;
use tower_http::services::ServeDir;
use tower_http::set_header::SetResponseHeaderLayer;

use crate::auth::{
    build_auth_cookie, build_csrf_cookie, constant_time_eq, create_guest_session, generate_token,
    is_automated_user_agent, resolve_admin_session, resolve_guest_session, AuthAdmin,
    ADMIN_COOKIE_NAME, CSRF_COOKIE_NAME, GUEST_COOKIE_NAME,
};
use crate::error::{AppError, AppResult};
use crate::i18n::Lang;
use crate::state::AppState;

pub fn render_template<T: Template>(tmpl: T) -> AppResult<Response> {
    let html = tmpl
        .render()
        .map_err(|e| AppError::Internal(format!("Template render error: {e}")))?;
    Ok(Html(html).into_response())
}

pub fn parse_lang(lang: &str) -> AppResult<Lang> {
    Lang::from_code(lang).ok_or(AppError::NotFound)
}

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
        axum::http::header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    headers.insert(
        axum::http::header::X_FRAME_OPTIONS,
        HeaderValue::from_static("DENY"),
    );
    headers.insert(
        axum::http::header::REFERRER_POLICY,
        HeaderValue::from_static("strict-origin-when-cross-origin"),
    );
    headers.insert(
        axum::http::HeaderName::from_static("permissions-policy"),
        HeaderValue::from_static("camera=(), microphone=(), geolocation=()"),
    );
    headers.insert(
        axum::http::header::CONTENT_SECURITY_POLICY,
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

pub async fn require_admin(state: &AppState, jar: &CookieJar) -> AppResult<AuthAdmin> {
    let raw = jar
        .get(ADMIN_COOKIE_NAME)
        .map(|c| c.value())
        .unwrap_or_default();
    resolve_admin_session(&state.pool, raw, &state.config)
        .await
        .ok_or(AppError::Unauthorized)
}

pub async fn require_super_admin(state: &AppState, jar: &CookieJar) -> AppResult<AuthAdmin> {
    let admin = require_admin(state, jar).await?;
    if !admin.is_super_admin() {
        return Err(AppError::Forbidden);
    }
    Ok(admin)
}

pub fn build_router(state: AppState) -> Router {
    let media_service = ServeDir::new(&state.config.uploads_dir);
    let static_service = ServeDir::new("static");

    // 160 MB body limit accommodates 150 MB video upload + multipart framing
    let upload_body_limit = state.config.max_video_bytes + 10 * 1024 * 1024;

    Router::new()
        // Public SSR
        .route("/", get(public::root_redirect))
        .route("/:lang", get(public::home_page))
        .route("/:lang/", get(public::home_page))
        .route("/:lang/games", get(public::games_catalog_page))
        .route("/:lang/games/:slug", get(public::game_detail_page))
        .route("/:lang/categories", get(public::categories_page))
        .route("/:lang/favorites", get(public::favorites_page))
        // Admin Auth
        .route("/admin/login", get(admin::login_page).post(admin::login_submit))
        .route("/admin/logout", post(admin::logout_submit))
        // Admin CMS
        .route("/admin", get(admin::dashboard_page))
        .route("/admin/", get(admin::dashboard_page))
        .route("/admin/games", get(admin::games_list_page))
        .route("/admin/games/new", get(admin::game_new_page).post(admin::game_create_submit))
        .route("/admin/games/:id/edit", get(admin::game_edit_page).post(admin::game_update_submit))
        .route("/admin/games/:id/delete", post(admin::game_delete_submit))
        .route("/admin/categories", get(admin::categories_page).post(admin::categories_submit))
        .route("/admin/platforms", get(admin::platforms_page).post(admin::platforms_submit))
        .route("/admin/age-ratings", get(admin::age_ratings_page).post(admin::age_ratings_submit))
        .route("/admin/game-modes", get(admin::game_modes_page).post(admin::game_modes_submit))
        .route("/admin/admins", get(admin::admins_page).post(admin::admins_submit))
        .route("/admin/settings", get(admin::settings_page).post(admin::settings_submit))
        .route("/admin/activity", get(admin::activity_page))
        // REST API
        .route("/api/games", get(api::list_games))
        .route("/api/games/:id/like", post(api::like_game).delete(api::unlike_game))
        .route("/api/favorites", get(api::list_favorites))
        .route("/api/admin/games/:id/media", post(api::upload_or_link_media))
        .route("/api/admin/games/:id/media/reorder", patch(api::reorder_media))
        .route("/api/admin/media/:id", delete(api::delete_media))
        .route("/api/admin/games/:id/status", post(api::set_game_status))
        .route("/api/admin/games/:id/featured", post(api::toggle_featured))
        .route("/api/admin/games/:id", delete(api::delete_game))
        // Static & Media serving with nosniff header
        .nest_service("/static", static_service)
        .nest_service(
            "/media",
            axum::Router::new()
                .fallback_service(media_service)
                .layer(SetResponseHeaderLayer::overriding(
                    axum::http::header::X_CONTENT_TYPE_OPTIONS,
                    HeaderValue::from_static("nosniff"),
                )),
        )
        .layer(DefaultBodyLimit::max(upload_body_limit))
        .layer(middleware::from_fn(security_headers_middleware))
        .fallback(fallback_not_found)
        .with_state(state)
}

async fn fallback_not_found() -> (StatusCode, Html<&'static str>) {
    (
        StatusCode::NOT_FOUND,
        Html("<!doctype html><html><body><h1>404 - Not Found</h1></body></html>"),
    )
}
