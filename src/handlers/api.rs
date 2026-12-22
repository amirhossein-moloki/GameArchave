use std::net::SocketAddr;
use std::time::Duration;

use axum::extract::{ConnectInfo, Multipart, Path, Query, State};
use axum::http::HeaderMap;
use axum::response::{IntoResponse, Response};
use axum::Json;
use axum_extra::extract::cookie::CookieJar;
use serde::{Deserialize, Serialize};

use crate::auth::{build_auth_cookie, clear_cookie, ADMIN_COOKIE_NAME};
use crate::error::{AppError, AppResult};
use crate::filters::GameFilterQuery;
use crate::handlers::{
    extract_client_ip, require_admin, require_super_admin, resolve_or_create_guest,
    verify_guest_csrf,
};
use crate::media::{read_field_bounded, save_upload, UploadKind};
use crate::models::{GameDetail, GameStatus, GameSummary};
use crate::services::{admin as admin_svc, game, game::DashboardStats, like, settings};
use crate::state::AppState;

#[derive(Serialize)]
pub struct PaginatedGamesResponse {
    pub items: Vec<GameSummary>,
    pub total_count: i64,
    pub page: i64,
    pub per_page: i64,
    pub total_pages: i64,
}

pub async fn list_games(
    State(state): State<AppState>,
    Query(pairs): Query<Vec<(String, String)>>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .rate_limiter
        .check_and_increment(&format!("api_games:{ip}"), 120, Duration::from_secs(60))
        .await?;

    let ws = settings::get_settings(&state.pool, &state.cache).await?;
    if ws.maintenance_mode {
        return Err(AppError::ServiceUnavailable(
            "The site is temporarily under maintenance".to_string(),
        ));
    }

    let lang = pairs
        .iter()
        .find(|(k, _)| k == "lang")
        .map(|(_, v)| v.as_str())
        .filter(|l| *l == "fa" || *l == "en")
        .unwrap_or("fa");

    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;
    let filter = GameFilterQuery::from_raw_pairs(&pairs, ws.games_per_page);
    let (items, total_count) =
        game::filter_published_games(&state.pool, &filter, lang, guest_sid).await?;
    let total_pages = ((total_count + filter.per_page - 1) / filter.per_page).max(1);

    Ok((
        jar,
        Json(PaginatedGamesResponse {
            items,
            total_count,
            page: filter.page,
            per_page: filter.per_page,
            total_pages,
        }),
    )
        .into_response())
}

pub async fn like_game(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    verify_guest_csrf(&jar, &headers)?;
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .rate_limiter
        .check_and_increment(&format!("like:{ip}"), 60, Duration::from_secs(60))
        .await?;

    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, true, true).await?;
    let sid = guest_sid.ok_or(AppError::Forbidden)?;
    let result = like::like_game(&state.pool, sid, game_id).await?;
    Ok((jar, Json(result)).into_response())
}

pub async fn unlike_game(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    verify_guest_csrf(&jar, &headers)?;
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .rate_limiter
        .check_and_increment(&format!("like:{ip}"), 60, Duration::from_secs(60))
        .await?;

    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, true).await?;
    let result = match guest_sid {
        Some(sid) => like::unlike_game(&state.pool, sid, game_id).await?,
        None => like::LikeState {
            game_id,
            liked: false,
            like_count: 0,
        },
    };
    Ok((jar, Json(result)).into_response())
}

pub async fn list_favorites(
    State(state): State<AppState>,
    Query(pairs): Query<Vec<(String, String)>>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let lang = pairs
        .iter()
        .find(|(k, _)| k == "lang")
        .map(|(_, v)| v.as_str())
        .filter(|l| *l == "fa" || *l == "en")
        .unwrap_or("fa");

    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;
    let items = match guest_sid {
        Some(sid) => like::list_favorites(&state.pool, sid, lang).await?,
        None => Vec::new(),
    };
    Ok((jar, Json(items)).into_response())
}

fn verify_admin_csrf_header(admin: &crate::auth::AuthAdmin, headers: &HeaderMap) -> AppResult<()> {
    let token = headers
        .get("x-csrf-token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    admin.verify_csrf(token)
}

#[derive(Serialize)]
pub struct MediaCreatedResponse {
    pub id: i64,
}

pub async fn upload_or_link_media(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> AppResult<Json<MediaCreatedResponse>> {
    let admin = require_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;

    let mut media_type = "image".to_string();
    let mut source_type = "uploaded_file".to_string();
    let mut external_url = String::new();
    let mut title = String::new();
    let mut alt_text = String::new();
    let mut file_bytes: Option<(String, Option<String>, Vec<u8>)> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::Validation(format!("Invalid multipart payload: {e}")))?
    {
        let name = field.name().unwrap_or_default().to_string();
        match name.as_str() {
            "media_type" => {
                media_type = field.text().await.unwrap_or_default();
            }
            "source_type" => {
                source_type = field.text().await.unwrap_or_default();
            }
            "external_url" => {
                external_url = field.text().await.unwrap_or_default();
            }
            "title" => {
                title = field.text().await.unwrap_or_default();
            }
            "alt_text" => {
                alt_text = field.text().await.unwrap_or_default();
            }
            "file" => {
                let filename = field.file_name().unwrap_or("upload.bin").to_string();
                let ct = field.content_type().map(|s| s.to_string());
                let max_bytes = if media_type == "video" {
                    state.config.max_video_bytes
                } else {
                    state.config.max_image_bytes
                };
                let data = read_field_bounded(field, max_bytes).await?;
                if !data.is_empty() {
                    file_bytes = Some((filename, ct, data));
                }
            }
            _ => {}
        }
    }

    if source_type == "external_url" {
        let id = game::add_external_video(&state.pool, &admin, game_id, &external_url, &title, None)
            .await?;
        return Ok(Json(MediaCreatedResponse { id }));
    }

    let (filename, ct, bytes) =
        file_bytes.ok_or_else(|| AppError::Validation("Media file is required".to_string()))?;

    let (kind, subdir, max_bytes) = if media_type == "video" {
        (UploadKind::Video, "gallery/videos", state.config.max_video_bytes)
    } else {
        media_type = "image".to_string();
        (UploadKind::Image, "gallery/images", state.config.max_image_bytes)
    };

    let saved = save_upload(
        &state.config.uploads_dir,
        subdir,
        &filename,
        ct.as_deref(),
        &bytes,
        max_bytes,
        kind,
    )
    .await?;

    let id = game::add_uploaded_media(
        &state.pool,
        &admin,
        game_id,
        &media_type,
        &saved.relative_path,
        None,
        &title,
        &alt_text,
        &saved.mime_type,
        saved.size_bytes,
    )
    .await?;

    Ok(Json(MediaCreatedResponse { id }))
}

#[derive(Deserialize)]
pub struct ReorderPayload {
    pub ordered_ids: Vec<i64>,
}

pub async fn reorder_media(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<ReorderPayload>,
) -> AppResult<Json<serde_json::Value>> {
    let admin = require_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    game::reorder_media(&state.pool, &admin, game_id, &payload.ordered_ids).await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn delete_media(
    State(state): State<AppState>,
    Path(media_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Json<serde_json::Value>> {
    let admin = require_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    game::delete_media(&state.pool, &state.config.uploads_dir, &admin, media_id).await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct StatusPayload {
    pub status: String,
}

pub async fn set_game_status(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<StatusPayload>,
) -> AppResult<Json<serde_json::Value>> {
    let admin = require_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let status = GameStatus::from_str(&payload.status)
        .ok_or_else(|| AppError::Validation("Invalid status".to_string()))?;
    game::set_game_status(&state.pool, &admin, game_id, status).await?;
    Ok(Json(serde_json::json!({ "status": status.as_str() })))
}

pub async fn toggle_featured(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Json<serde_json::Value>> {
    let admin = require_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let is_featured = game::toggle_game_featured(&state.pool, &admin, game_id).await?;
    Ok(Json(serde_json::json!({ "is_featured": is_featured })))
}

#[derive(Serialize)]
pub struct GameDetailResponse {
    pub detail: GameDetail,
    pub related: Vec<GameSummary>,
}

#[derive(Deserialize)]
pub struct LangQuery {
    pub lang: Option<String>,
}

pub async fn get_game_detail(
    State(state): State<AppState>,
    Path(slug): Path<String>,
    Query(query): Query<LangQuery>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .rate_limiter
        .check_and_increment(&format!("api_game_detail:{ip}"), 120, Duration::from_secs(60))
        .await?;

    let ws = settings::get_settings(&state.pool, &state.cache).await?;
    if ws.maintenance_mode {
        return Err(AppError::ServiceUnavailable(
            "The site is temporarily under maintenance".to_string(),
        ));
    }

    let lang = query
        .lang
        .as_deref()
        .filter(|l| *l == "fa" || *l == "en")
        .unwrap_or("fa");

    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;
    let detail = game::get_published_game_by_slug(&state.pool, &slug, lang, guest_sid).await?;
    let related = game::get_related_games(&state.pool, detail.summary.id, lang, guest_sid, 4).await?;

    Ok((jar, Json(GameDetailResponse { detail, related })).into_response())
}

#[derive(Deserialize)]
pub struct AdminLoginPayload {
    pub username: String,
    pub password: String,
}

#[derive(Serialize)]
pub struct AdminSessionResponse {
    pub username: String,
    pub role: String,
    pub is_super_admin: bool,
    pub csrf_token: String,
}

pub async fn admin_login(
    State(state): State<AppState>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AdminLoginPayload>,
) -> AppResult<Response> {
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .rate_limiter
        .check_and_increment(&format!("admin_login:{ip}"), 20, Duration::from_secs(60))
        .await?;

    let (auth, raw_token) =
        admin_svc::login_admin(&state.pool, &state.config, &payload.username, &payload.password)
            .await?;
    let cookie = build_auth_cookie(
        ADMIN_COOKIE_NAME,
        raw_token,
        state.config.admin_session_max_hours * 3600,
        state.config.cookie_secure,
    );
    Ok((
        jar.add(cookie),
        Json(AdminSessionResponse {
            username: auth.username.clone(),
            role: auth.role.as_str().to_string(),
            is_super_admin: auth.is_super_admin(),
            csrf_token: auth.csrf_token,
        }),
    )
        .into_response())
}

pub async fn admin_logout(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let admin = require_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    admin_svc::logout_admin(&state.pool, &admin).await?;
    let cleared = clear_cookie(ADMIN_COOKIE_NAME, state.config.cookie_secure);
    Ok((jar.add(cleared), Json(serde_json::json!({ "ok": true }))).into_response())
}

pub async fn admin_me(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<AdminSessionResponse>> {
    let auth = require_admin(&state, &jar).await?;
    Ok(Json(AdminSessionResponse {
        username: auth.username.clone(),
        role: auth.role.as_str().to_string(),
        is_super_admin: auth.is_super_admin(),
        csrf_token: auth.csrf_token,
    }))
}

#[derive(Deserialize)]
pub struct AdminGamesQuery {
    pub status: Option<String>,
    pub q: Option<String>,
    pub page: Option<i64>,
}

#[derive(Serialize)]
pub struct AdminDashboardResponse {
    pub stats: DashboardStats,
    pub games: Vec<GameSummary>,
    pub total_count: i64,
}

pub async fn admin_dashboard(
    State(state): State<AppState>,
    Query(query): Query<AdminGamesQuery>,
    jar: CookieJar,
) -> AppResult<Json<AdminDashboardResponse>> {
    let _admin = require_admin(&state, &jar).await?;
    let stats = game::get_dashboard_stats(&state.pool).await?;
    let page = query.page.unwrap_or(1).max(1);
    let (games, total_count) = game::list_admin_games(
        &state.pool,
        query.status.as_deref(),
        query.q.as_deref(),
        page,
        50,
    )
    .await?;
    Ok(Json(AdminDashboardResponse {
        stats,
        games,
        total_count,
    }))
}

#[derive(Deserialize)]
pub struct AdminCreateGamePayload {
    pub slug: Option<String>,
    pub title_en: String,
    pub description_en: String,
    pub title_fa: String,
    pub description_fa: String,
    pub release_date: Option<String>,
    pub status: Option<String>,
    pub is_featured: Option<bool>,
    pub platform_ids: Vec<i64>,
}

pub async fn admin_create_game(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AdminCreateGamePayload>,
) -> AppResult<Json<serde_json::Value>> {
    let admin = require_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let status = match payload.status.as_deref().unwrap_or("draft") {
        "published" => GameStatus::Published,
        "archived" => GameStatus::Archived,
        _ => GameStatus::Draft,
    };
    let id = game::create_game(
        &state.pool,
        &admin,
        game::GameWriteInput {
            slug: payload.slug.unwrap_or_default(),
            title_fa: payload.title_fa,
            description_fa: payload.description_fa,
            title_en: payload.title_en,
            description_en: payload.description_en,
            ps4_cover_path: None,
            ps5_cover_path: None,
            age_rating_id: None,
            release_date: payload.release_date,
            status,
            is_featured: payload.is_featured.unwrap_or(false),
            platform_ids: payload.platform_ids,
            category_ids: vec![],
            game_mode_ids: vec![],
        },
    )
    .await?;
    let detail = game::get_admin_game_by_id(&state.pool, id).await?;
    Ok(Json(serde_json::json!({ "id": id, "slug": detail.summary.slug })))
}

pub async fn admin_get_game(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
) -> AppResult<Json<GameDetail>> {
    let _admin = require_admin(&state, &jar).await?;
    let detail = game::get_admin_game_by_id(&state.pool, game_id).await?;
    Ok(Json(detail))
}

pub async fn delete_game(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Json<serde_json::Value>> {
    let admin = require_super_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    game::delete_game_permanently(&state.pool, &state.config.uploads_dir, &admin, game_id).await?;
    Ok(Json(serde_json::json!({ "deleted": true })))
}
