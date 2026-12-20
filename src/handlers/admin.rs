use std::net::SocketAddr;
use std::time::Duration;

use askama::Template;
use axum::extract::{ConnectInfo, Form, Multipart, Path, Query, State};
use axum::http::HeaderMap;
use axum::response::{IntoResponse, Redirect, Response};
use axum_extra::extract::cookie::CookieJar;
use serde::Deserialize;

use crate::auth::{
    build_auth_cookie, clear_cookie, AuthAdmin, ADMIN_COOKIE_NAME,
};
use crate::error::{AppError, AppResult};
use crate::handlers::{
    ensure_csrf_cookie, extract_client_ip, render_template, require_admin, require_super_admin,
    verify_guest_csrf,
};
use crate::media::{read_field_bounded, save_upload, UploadKind};
use crate::models::{
    AdminActivityLog, AdminUser, AgeRating, Category, GameDetail, GameMode, GameStatus,
    GameSummary, Platform, RoleCode, WebsiteSettings,
};
use crate::services::game::{DashboardStats, GameWriteInput};
use crate::services::{activity, admin as admin_svc, game, settings, taxonomy};
use crate::state::AppState;

pub struct AdminCtx {
    pub username: String,
    pub is_super_admin: bool,
    pub csrf_token: String,
}

impl AdminCtx {
    fn from_auth(a: &AuthAdmin) -> Self {
        Self {
            username: a.username.clone(),
            is_super_admin: a.is_super_admin(),
            csrf_token: a.csrf_token.clone(),
        }
    }
}

#[derive(Template)]
#[template(path = "admin/login.html")]
struct LoginTemplate {
    csrf_token: String,
    error: String,
}

#[derive(Template)]
#[template(path = "admin/dashboard.html")]
struct DashboardTemplate {
    ctx: AdminCtx,
    stats: DashboardStats,
}

#[derive(Template)]
#[template(path = "admin/games_list.html")]
struct AdminGamesListTemplate {
    ctx: AdminCtx,
    games: Vec<GameSummary>,
    total_count: i64,
    page: i64,
    total_pages: i64,
    status_filter: String,
    q: String,
}

#[derive(Template)]
#[template(path = "admin/game_form.html")]
struct GameFormTemplate {
    ctx: AdminCtx,
    is_edit: bool,
    game: Option<GameDetail>,
    platforms: Vec<Platform>,
    categories: Vec<Category>,
    age_ratings: Vec<AgeRating>,
    game_modes: Vec<GameMode>,
    error: String,
}

impl GameFormTemplate {
    pub fn has_platform(&self, id: &i64) -> bool {
        self.game
            .as_ref()
            .is_some_and(|g| g.summary.platforms.iter().any(|p| p.id == *id))
    }
    pub fn has_category(&self, id: &i64) -> bool {
        self.game
            .as_ref()
            .is_some_and(|g| g.categories.iter().any(|c| c.id == *id))
    }
    pub fn has_mode(&self, id: &i64) -> bool {
        self.game
            .as_ref()
            .is_some_and(|g| g.game_modes.iter().any(|m| m.id == *id))
    }
    pub fn is_age_rating(&self, id: &i64) -> bool {
        self.game
            .as_ref()
            .and_then(|g| g.age_rating_id)
            .is_some_and(|aid| aid == *id)
    }
}

#[derive(Template)]
#[template(path = "admin/categories.html")]
struct AdminCategoriesTemplate {
    ctx: AdminCtx,
    categories: Vec<Category>,
    error: String,
}

#[derive(Template)]
#[template(path = "admin/platforms.html")]
struct AdminPlatformsTemplate {
    ctx: AdminCtx,
    platforms: Vec<Platform>,
    error: String,
}

#[derive(Template)]
#[template(path = "admin/age_ratings.html")]
struct AdminAgeRatingsTemplate {
    ctx: AdminCtx,
    age_ratings: Vec<AgeRating>,
    error: String,
}

#[derive(Template)]
#[template(path = "admin/game_modes.html")]
struct AdminGameModesTemplate {
    ctx: AdminCtx,
    game_modes: Vec<GameMode>,
    error: String,
}

#[derive(Template)]
#[template(path = "admin/admins.html")]
struct AdminUsersTemplate {
    ctx: AdminCtx,
    admins: Vec<AdminUser>,
    error: String,
}

#[derive(Template)]
#[template(path = "admin/settings.html")]
struct AdminSettingsTemplate {
    ctx: AdminCtx,
    settings: WebsiteSettings,
    saved: bool,
    error: String,
}

#[derive(Template)]
#[template(path = "admin/activity.html")]
struct AdminActivityTemplate {
    ctx: AdminCtx,
    logs: Vec<AdminActivityLog>,
    total_count: i64,
    page: i64,
    total_pages: i64,
}

pub async fn login_page(State(state): State<AppState>, jar: CookieJar) -> AppResult<Response> {
    let (jar, csrf) = ensure_csrf_cookie(jar, state.config.cookie_secure);
    let resp = render_template(LoginTemplate {
        csrf_token: csrf,
        error: String::new(),
    })?;
    Ok((jar, resp).into_response())
}

#[derive(Deserialize)]
pub struct LoginForm {
    pub username: String,
    pub password: String,
    pub csrf_token: String,
}

pub async fn login_submit(
    State(state): State<AppState>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
    Form(form): Form<LoginForm>,
) -> AppResult<Response> {
    // Double-submit CSRF check on login form
    let mut check_headers = headers.clone();
    if let Ok(hv) = axum::http::HeaderValue::from_str(&form.csrf_token) {
        check_headers.insert("x-csrf-token", hv);
    }
    verify_guest_csrf(&jar, &check_headers)?;

    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    let ip_key = format!("login_ip:{ip}");
    let rate_key = format!("login:{ip}:{}", form.username.trim().to_ascii_lowercase());
    if state
        .rate_limiter
        .check_and_increment(&ip_key, 20, Duration::from_secs(300))
        .await
        .is_err()
        || state
            .rate_limiter
            .check_and_increment(&rate_key, 10, Duration::from_secs(300))
            .await
            .is_err()
    {
        return render_template(LoginTemplate {
            csrf_token: form.csrf_token,
            error: "Too many login attempts. Please wait a few minutes.".to_string(),
        });
    }

    match admin_svc::login_admin(&state.pool, &state.config, &form.username, &form.password).await {
        Ok((_auth, raw_token)) => {
            let cookie = build_auth_cookie(
                ADMIN_COOKIE_NAME,
                raw_token,
                state.config.admin_session_max_hours * 3600,
                state.config.cookie_secure,
            );
            Ok((jar.add(cookie), Redirect::to("/admin")).into_response())
        }
        Err(_) => render_template(LoginTemplate {
            csrf_token: form.csrf_token,
            error: "Invalid username or password.".to_string(),
        }),
    }
}

#[derive(Deserialize)]
pub struct CsrfOnlyForm {
    pub csrf_token: String,
}

pub async fn logout_submit(
    State(state): State<AppState>,
    jar: CookieJar,
    Form(form): Form<CsrfOnlyForm>,
) -> AppResult<Response> {
    if let Ok(auth) = require_admin(&state, &jar).await {
        auth.verify_csrf(&form.csrf_token)?;
        admin_svc::logout_admin(&state.pool, &auth).await?;
    }
    let cleared = clear_cookie(ADMIN_COOKIE_NAME, state.config.cookie_secure);
    Ok((jar.add(cleared), Redirect::to("/admin/login")).into_response())
}

pub async fn dashboard_page(State(state): State<AppState>, jar: CookieJar) -> AppResult<Response> {
    let Ok(auth) = require_admin(&state, &jar).await else {
        return Ok(Redirect::to("/admin/login").into_response());
    };
    let stats = game::get_dashboard_stats(&state.pool).await?;
    render_template(DashboardTemplate {
        ctx: AdminCtx::from_auth(&auth),
        stats,
    })
}

#[derive(Deserialize)]
pub struct AdminGamesQuery {
    pub status: Option<String>,
    pub q: Option<String>,
    pub page: Option<i64>,
}

pub async fn games_list_page(
    State(state): State<AppState>,
    jar: CookieJar,
    Query(query): Query<AdminGamesQuery>,
) -> AppResult<Response> {
    let Ok(auth) = require_admin(&state, &jar).await else {
        return Ok(Redirect::to("/admin/login").into_response());
    };
    let page = query.page.unwrap_or(1).max(1);
    let per_page = 20;
    let (games, total_count) = game::list_admin_games(
        &state.pool,
        query.status.as_deref(),
        query.q.as_deref(),
        page,
        per_page,
    )
    .await?;
    let total_pages = ((total_count + per_page - 1) / per_page).max(1);

    render_template(AdminGamesListTemplate {
        ctx: AdminCtx::from_auth(&auth),
        games,
        total_count,
        page,
        total_pages,
        status_filter: query.status.unwrap_or_default(),
        q: query.q.unwrap_or_default(),
    })
}

pub async fn game_new_page(State(state): State<AppState>, jar: CookieJar) -> AppResult<Response> {
    let Ok(auth) = require_admin(&state, &jar).await else {
        return Ok(Redirect::to("/admin/login").into_response());
    };
    let platforms = taxonomy::list_platforms(&state.pool, &state.cache, true).await?;
    let categories = taxonomy::list_categories(&state.pool, &state.cache, false).await?;
    let age_ratings = taxonomy::list_age_ratings(&state.pool, &state.cache, true).await?;
    let game_modes = taxonomy::list_game_modes(&state.pool, &state.cache, true).await?;

    render_template(GameFormTemplate {
        ctx: AdminCtx::from_auth(&auth),
        is_edit: false,
        game: None,
        platforms,
        categories,
        age_ratings,
        game_modes,
        error: String::new(),
    })
}

pub async fn game_edit_page(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
) -> AppResult<Response> {
    let Ok(auth) = require_admin(&state, &jar).await else {
        return Ok(Redirect::to("/admin/login").into_response());
    };
    let detail = game::get_admin_game_by_id(&state.pool, id).await?;
    let platforms = taxonomy::list_platforms(&state.pool, &state.cache, false).await?;
    let categories = taxonomy::list_categories(&state.pool, &state.cache, false).await?;
    let age_ratings = taxonomy::list_age_ratings(&state.pool, &state.cache, false).await?;
    let game_modes = taxonomy::list_game_modes(&state.pool, &state.cache, false).await?;

    render_template(GameFormTemplate {
        ctx: AdminCtx::from_auth(&auth),
        is_edit: true,
        game: Some(detail),
        platforms,
        categories,
        age_ratings,
        game_modes,
        error: String::new(),
    })
}

async fn parse_game_multipart(
    state: &AppState,
    auth: &AuthAdmin,
    mut multipart: Multipart,
) -> AppResult<GameWriteInput> {
    let mut csrf = String::new();
    let mut slug = String::new();
    let mut title_fa = String::new();
    let mut description_fa = String::new();
    let mut title_en = String::new();
    let mut description_en = String::new();
    let mut ps4_cover_path: Option<String> = None;
    let mut ps5_cover_path: Option<String> = None;
    let mut age_rating_id: Option<i64> = None;
    let mut release_date: Option<String> = None;
    let mut status = GameStatus::Draft;
    let mut is_featured = false;
    let mut platform_ids = Vec::new();
    let mut category_ids = Vec::new();
    let mut game_mode_ids = Vec::new();

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::Validation(format!("Invalid form submission: {e}")))?
    {
        let name = field.name().unwrap_or_default().to_string();
        match name.as_str() {
            "csrf_token" => csrf = field.text().await.unwrap_or_default(),
            "slug" => slug = field.text().await.unwrap_or_default(),
            "title_fa" => title_fa = field.text().await.unwrap_or_default(),
            "description_fa" => description_fa = field.text().await.unwrap_or_default(),
            "title_en" => title_en = field.text().await.unwrap_or_default(),
            "description_en" => description_en = field.text().await.unwrap_or_default(),
            "age_rating_id" => {
                let txt = field.text().await.unwrap_or_default();
                age_rating_id = txt.trim().parse().ok();
            }
            "release_date" => {
                let txt = field.text().await.unwrap_or_default();
                if !txt.trim().is_empty() {
                    release_date = Some(txt.trim().to_string());
                }
            }
            "status" => {
                let txt = field.text().await.unwrap_or_default();
                status = GameStatus::from_str(txt.trim()).unwrap_or(GameStatus::Draft);
            }
            "is_featured" => {
                let txt = field.text().await.unwrap_or_default();
                is_featured = matches!(txt.as_str(), "1" | "true" | "on");
            }
            "platform_ids" => {
                if let Ok(id) = field.text().await.unwrap_or_default().parse::<i64>() {
                    platform_ids.push(id);
                }
            }
            "category_ids" => {
                if let Ok(id) = field.text().await.unwrap_or_default().parse::<i64>() {
                    category_ids.push(id);
                }
            }
            "game_mode_ids" => {
                if let Ok(id) = field.text().await.unwrap_or_default().parse::<i64>() {
                    game_mode_ids.push(id);
                }
            }
            "ps4_cover" | "ps5_cover" => {
                let filename = field.file_name().unwrap_or("cover.jpg").to_string();
                let ct = field.content_type().map(|s| s.to_string());
                let bytes = read_field_bounded(field, state.config.max_image_bytes).await?;
                if !bytes.is_empty() {
                    let saved = save_upload(
                        &state.config.uploads_dir,
                        "covers",
                        &filename,
                        ct.as_deref(),
                        &bytes,
                        state.config.max_image_bytes,
                        UploadKind::Image,
                    )
                    .await?;
                    if name == "ps4_cover" {
                        ps4_cover_path = Some(saved.relative_path);
                    } else {
                        ps5_cover_path = Some(saved.relative_path);
                    }
                }
            }
            _ => {}
        }
    }

    auth.verify_csrf(&csrf)?;

    Ok(GameWriteInput {
        slug,
        title_fa,
        description_fa,
        title_en,
        description_en,
        ps4_cover_path,
        ps5_cover_path,
        age_rating_id,
        release_date,
        status,
        is_featured,
        platform_ids,
        category_ids,
        game_mode_ids,
    })
}

pub async fn game_create_submit(
    State(state): State<AppState>,
    jar: CookieJar,
    multipart: Multipart,
) -> AppResult<Response> {
    let auth = require_admin(&state, &jar).await?;
    let input = parse_game_multipart(&state, &auth, multipart).await?;
    let id = game::create_game(&state.pool, &auth, input).await?;
    Ok(Redirect::to(&format!("/admin/games/{id}/edit")).into_response())
}

pub async fn game_update_submit(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    multipart: Multipart,
) -> AppResult<Response> {
    let auth = require_admin(&state, &jar).await?;
    let input = parse_game_multipart(&state, &auth, multipart).await?;
    game::update_game(&state.pool, &auth, id, input).await?;
    Ok(Redirect::to(&format!("/admin/games/{id}/edit")).into_response())
}

pub async fn game_delete_submit(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    Form(form): Form<CsrfOnlyForm>,
) -> AppResult<Response> {
    let auth = require_super_admin(&state, &jar).await?;
    auth.verify_csrf(&form.csrf_token)?;
    game::delete_game_permanently(&state.pool, &state.config.uploads_dir, &auth, id).await?;
    Ok(Redirect::to("/admin/games").into_response())
}

// --- Categories ---

pub async fn categories_page(State(state): State<AppState>, jar: CookieJar) -> AppResult<Response> {
    let Ok(auth) = require_admin(&state, &jar).await else {
        return Ok(Redirect::to("/admin/login").into_response());
    };
    let categories = taxonomy::list_categories(&state.pool, &state.cache, false).await?;
    render_template(AdminCategoriesTemplate {
        ctx: AdminCtx::from_auth(&auth),
        categories,
        error: String::new(),
    })
}

pub async fn categories_submit(
    State(state): State<AppState>,
    jar: CookieJar,
    mut multipart: Multipart,
) -> AppResult<Response> {
    let auth = require_admin(&state, &jar).await?;
    let mut csrf = String::new();
    let mut id: Option<i64> = None;
    let mut slug = String::new();
    let mut name_fa = String::new();
    let mut description_fa = String::new();
    let mut name_en = String::new();
    let mut description_en = String::new();
    let mut display_order: i64 = 0;
    let mut is_active = false;
    let mut image_path: Option<String> = None;

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::Validation(format!("Invalid form: {e}")))?
    {
        let fname = field.name().unwrap_or_default().to_string();
        match fname.as_str() {
            "csrf_token" => csrf = field.text().await.unwrap_or_default(),
            "id" => id = field.text().await.unwrap_or_default().trim().parse().ok(),
            "slug" => slug = field.text().await.unwrap_or_default(),
            "name_fa" => name_fa = field.text().await.unwrap_or_default(),
            "description_fa" => description_fa = field.text().await.unwrap_or_default(),
            "name_en" => name_en = field.text().await.unwrap_or_default(),
            "description_en" => description_en = field.text().await.unwrap_or_default(),
            "display_order" => {
                display_order = field.text().await.unwrap_or_default().parse().unwrap_or(0)
            }
            "is_active" => {
                is_active = matches!(field.text().await.unwrap_or_default().as_str(), "1" | "true" | "on")
            }
            "image" => {
                let filename = field.file_name().unwrap_or("cat.jpg").to_string();
                let ct = field.content_type().map(|s| s.to_string());
                let bytes = read_field_bounded(field, state.config.max_image_bytes).await?;
                if !bytes.is_empty() {
                    let saved = save_upload(
                        &state.config.uploads_dir,
                        "categories",
                        &filename,
                        ct.as_deref(),
                        &bytes,
                        state.config.max_image_bytes,
                        UploadKind::Image,
                    )
                    .await?;
                    image_path = Some(saved.relative_path);
                }
            }
            _ => {}
        }
    }

    auth.verify_csrf(&csrf)?;
    if let Some(cid) = id {
        taxonomy::update_category(
            &state.pool,
            &state.cache,
            &auth,
            cid,
            &slug,
            &name_fa,
            &description_fa,
            &name_en,
            &description_en,
            image_path,
            display_order,
            is_active,
        )
        .await?;
    } else {
        taxonomy::create_category(
            &state.pool,
            &state.cache,
            &auth,
            &slug,
            &name_fa,
            &description_fa,
            &name_en,
            &description_en,
            image_path,
            display_order,
            true,
        )
        .await?;
    }
    Ok(Redirect::to("/admin/categories").into_response())
}

// --- Platforms (Super Admin only) ---

pub async fn platforms_page(State(state): State<AppState>, jar: CookieJar) -> AppResult<Response> {
    let Ok(auth) = require_super_admin(&state, &jar).await else {
        return Err(AppError::Forbidden);
    };
    let platforms = taxonomy::list_platforms(&state.pool, &state.cache, false).await?;
    render_template(AdminPlatformsTemplate {
        ctx: AdminCtx::from_auth(&auth),
        platforms,
        error: String::new(),
    })
}

#[derive(Deserialize)]
pub struct PlatformForm {
    pub csrf_token: String,
    pub id: Option<i64>,
    pub code: Option<String>,
    pub name: String,
    pub display_order: Option<i64>,
    pub is_active: Option<String>,
}

pub async fn platforms_submit(
    State(state): State<AppState>,
    jar: CookieJar,
    Form(form): Form<PlatformForm>,
) -> AppResult<Response> {
    let auth = require_super_admin(&state, &jar).await?;
    auth.verify_csrf(&form.csrf_token)?;
    let order = form.display_order.unwrap_or(0);
    if let Some(id) = form.id {
        let active = form.is_active.is_some();
        taxonomy::update_platform(&state.pool, &state.cache, &auth, id, &form.name, active, order)
            .await?;
    } else {
        let code = form.code.as_deref().unwrap_or_default();
        taxonomy::create_platform(&state.pool, &state.cache, &auth, code, &form.name, order).await?;
    }
    Ok(Redirect::to("/admin/platforms").into_response())
}

// --- Age Ratings ---

pub async fn age_ratings_page(State(state): State<AppState>, jar: CookieJar) -> AppResult<Response> {
    let Ok(auth) = require_admin(&state, &jar).await else {
        return Ok(Redirect::to("/admin/login").into_response());
    };
    let age_ratings = taxonomy::list_age_ratings(&state.pool, &state.cache, false).await?;
    render_template(AdminAgeRatingsTemplate {
        ctx: AdminCtx::from_auth(&auth),
        age_ratings,
        error: String::new(),
    })
}

#[derive(Deserialize)]
pub struct AgeRatingForm {
    pub csrf_token: String,
    pub id: Option<i64>,
    pub code: Option<String>,
    pub label: String,
    pub minimum_age: Option<i64>,
    pub display_order: Option<i64>,
    pub is_active: Option<String>,
}

pub async fn age_ratings_submit(
    State(state): State<AppState>,
    jar: CookieJar,
    Form(form): Form<AgeRatingForm>,
) -> AppResult<Response> {
    let auth = require_admin(&state, &jar).await?;
    auth.verify_csrf(&form.csrf_token)?;
    let order = form.display_order.unwrap_or(0);
    if let Some(id) = form.id {
        taxonomy::update_age_rating(
            &state.pool,
            &state.cache,
            &auth,
            id,
            &form.label,
            form.minimum_age,
            form.is_active.is_some(),
            order,
        )
        .await?;
    } else {
        taxonomy::create_age_rating(
            &state.pool,
            &state.cache,
            &auth,
            form.code.as_deref().unwrap_or_default(),
            &form.label,
            form.minimum_age,
            order,
        )
        .await?;
    }
    Ok(Redirect::to("/admin/age-ratings").into_response())
}

// --- Game Modes ---

pub async fn game_modes_page(State(state): State<AppState>, jar: CookieJar) -> AppResult<Response> {
    let Ok(auth) = require_admin(&state, &jar).await else {
        return Ok(Redirect::to("/admin/login").into_response());
    };
    let game_modes = taxonomy::list_game_modes(&state.pool, &state.cache, false).await?;
    render_template(AdminGameModesTemplate {
        ctx: AdminCtx::from_auth(&auth),
        game_modes,
        error: String::new(),
    })
}

#[derive(Deserialize)]
pub struct GameModeForm {
    pub csrf_token: String,
    pub id: Option<i64>,
    pub code: Option<String>,
    pub name_fa: String,
    pub name_en: String,
    pub display_order: Option<i64>,
    pub is_active: Option<String>,
}

pub async fn game_modes_submit(
    State(state): State<AppState>,
    jar: CookieJar,
    Form(form): Form<GameModeForm>,
) -> AppResult<Response> {
    let auth = require_admin(&state, &jar).await?;
    auth.verify_csrf(&form.csrf_token)?;
    let order = form.display_order.unwrap_or(0);
    if let Some(id) = form.id {
        taxonomy::update_game_mode(
            &state.pool,
            &state.cache,
            &auth,
            id,
            &form.name_fa,
            &form.name_en,
            form.is_active.is_some(),
            order,
        )
        .await?;
    } else {
        taxonomy::create_game_mode(
            &state.pool,
            &state.cache,
            &auth,
            form.code.as_deref().unwrap_or_default(),
            &form.name_fa,
            &form.name_en,
            order,
        )
        .await?;
    }
    Ok(Redirect::to("/admin/game-modes").into_response())
}

// --- Administrators (Super Admin only) ---

pub async fn admins_page(State(state): State<AppState>, jar: CookieJar) -> AppResult<Response> {
    let auth = require_super_admin(&state, &jar).await?;
    let admins = admin_svc::list_admins(&state.pool, &auth).await?;
    render_template(AdminUsersTemplate {
        ctx: AdminCtx::from_auth(&auth),
        admins,
        error: String::new(),
    })
}

#[derive(Deserialize)]
pub struct AdminManageForm {
    pub csrf_token: String,
    pub id: Option<i64>,
    pub username: Option<String>,
    pub password: Option<String>,
    pub role: String,
    pub is_active: Option<String>,
}

pub async fn admins_submit(
    State(state): State<AppState>,
    jar: CookieJar,
    Form(form): Form<AdminManageForm>,
) -> AppResult<Response> {
    let auth = require_super_admin(&state, &jar).await?;
    auth.verify_csrf(&form.csrf_token)?;
    let role = RoleCode::from_str(&form.role)
        .ok_or_else(|| AppError::Validation("Invalid role".to_string()))?;

    if let Some(id) = form.id {
        admin_svc::update_admin(
            &state.pool,
            &auth,
            id,
            role,
            form.is_active.is_some(),
            form.password.as_deref(),
        )
        .await?;
    } else {
        admin_svc::create_admin(
            &state.pool,
            &auth,
            form.username.as_deref().unwrap_or_default(),
            form.password.as_deref().unwrap_or_default(),
            role,
        )
        .await?;
    }
    Ok(Redirect::to("/admin/admins").into_response())
}

// --- Website Settings (General: Admin + Super Admin, Sensitive: Super Admin only) ---

pub async fn settings_page(State(state): State<AppState>, jar: CookieJar) -> AppResult<Response> {
    let Ok(auth) = require_admin(&state, &jar).await else {
        return Ok(Redirect::to("/admin/login").into_response());
    };
    let ws = settings::get_settings(&state.pool, &state.cache).await?;
    render_template(AdminSettingsTemplate {
        ctx: AdminCtx::from_auth(&auth),
        settings: ws,
        saved: false,
        error: String::new(),
    })
}

pub async fn settings_submit(
    State(state): State<AppState>,
    jar: CookieJar,
    mut multipart: Multipart,
) -> AppResult<Response> {
    let auth = require_admin(&state, &jar).await?;
    let mut csrf = String::new();
    let mut updates: Vec<(String, String)> = Vec::new();

    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::Validation(format!("Invalid form: {e}")))?
    {
        let name = field.name().unwrap_or_default().to_string();
        match name.as_str() {
            "csrf_token" => csrf = field.text().await.unwrap_or_default(),
            "site_name_fa"
            | "site_name_en"
            | "site_description_fa"
            | "site_description_en"
            | "games_per_page"
            | "featured_limit"
            | "default_language"
            | "maintenance_mode" => {
                let val = field.text().await.unwrap_or_default();
                updates.push((name, val));
            }
            "logo" | "favicon" => {
                let filename = field.file_name().unwrap_or("brand.png").to_string();
                let ct = field.content_type().map(|s| s.to_string());
                let bytes = read_field_bounded(field, state.config.max_image_bytes).await?;
                if !bytes.is_empty() {
                    let saved = save_upload(
                        &state.config.uploads_dir,
                        "branding",
                        &filename,
                        ct.as_deref(),
                        &bytes,
                        state.config.max_image_bytes,
                        UploadKind::Image,
                    )
                    .await?;
                    let key = if name == "logo" {
                        "logo_path"
                    } else {
                        "favicon_path"
                    };
                    updates.push((key.to_string(), saved.relative_path));
                }
            }
            _ => {}
        }
    }

    auth.verify_csrf(&csrf)?;
    settings::update_settings(&state.pool, &state.cache, &auth, &updates).await?;
    let ws = settings::get_settings(&state.pool, &state.cache).await?;
    render_template(AdminSettingsTemplate {
        ctx: AdminCtx::from_auth(&auth),
        settings: ws,
        saved: true,
        error: String::new(),
    })
}

// --- Activity Log Viewer (Super Admin only, read-only) ---

#[derive(Deserialize)]
pub struct ActivityQuery {
    pub page: Option<i64>,
}

pub async fn activity_page(
    State(state): State<AppState>,
    jar: CookieJar,
    Query(query): Query<ActivityQuery>,
) -> AppResult<Response> {
    let auth = require_super_admin(&state, &jar).await?;
    let page = query.page.unwrap_or(1).max(1);
    let per_page = 30;
    let (logs, total_count) =
        activity::list_recent_logs(&state.pool, per_page, (page - 1) * per_page).await?;
    let total_pages = ((total_count + per_page - 1) / per_page).max(1);

    render_template(AdminActivityTemplate {
        ctx: AdminCtx::from_auth(&auth),
        logs,
        total_count,
        page,
        total_pages,
    })
}
