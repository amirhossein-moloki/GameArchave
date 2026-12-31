use std::collections::HashMap;
use std::net::SocketAddr;
use std::time::Duration;

use axum::extract::{ConnectInfo, Multipart, Path, Query, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use axum_extra::extract::cookie::CookieJar;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use crate::auth::{build_auth_cookie, clear_cookie, ADMIN_COOKIE_NAME};
use crate::db;
use crate::error::{AppError, AppResult};
use crate::filters::GameFilterQuery;
use crate::handlers::{
    ensure_csrf_cookie, extract_client_ip, require_authenticated, require_platform_admin,
    require_store_owner, require_super_admin, resolve_or_create_guest, verify_guest_csrf,
};
use crate::media::{read_field_bounded, UploadKind};
use crate::models::{
    AdminActivityLog, AdminUser, AgeRating, Category, Company, CustomDesignRequest, GameDetail, GameMode,
    GameStatus, GameSummary, PlanEntitlements, Platform, PublicStoreInfo, RoleCode, Store,
    StoreCustomization, StoreGameItem, StoreRequest, SubscriptionHistory, SubscriptionPayment,
    SubscriptionPlan, WebsiteSettings,
};
use crate::services::{
    activity, admin as admin_svc, email_otp, game, game::DashboardStats, like, settings, store,
    taxonomy,
};
use crate::state::AppState;

fn verify_admin_csrf_header(admin: &crate::auth::AuthAdmin, headers: &HeaderMap) -> AppResult<()> {
    let token = headers
        .get("x-csrf-token")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default();
    admin.verify_csrf(token)
}

// ============================================================================
// 1. Health & Public Platform
// ============================================================================

#[derive(Serialize)]
pub struct HealthResponse {
    pub status: &'static str,
    pub postgres: bool,
    pub redis: bool,
}

pub async fn health_check(State(state): State<AppState>) -> Response {
    let pg_ok = db::health_check(&state.pool).await;
    let redis_ok = state.redis.ping().await;
    let ok = pg_ok && redis_ok;
    let status = if ok {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    };
    (
        status,
        Json(HealthResponse {
            status: if ok { "ok" } else { "degraded" },
            postgres: pg_ok,
            redis: redis_ok,
        }),
    )
        .into_response()
}

#[derive(Deserialize)]
pub struct SubmitStoreRequestPayload {
    pub store_name: String,
    pub owner_name: String,
    pub phone: String,
    pub email: String,
    #[serde(default)]
    pub city: String,
    #[serde(default)]
    pub note: String,
}

pub async fn submit_store_request(
    State(state): State<AppState>,
    peer: Option<ConnectInfo<SocketAddr>>,
    headers: HeaderMap,
    Json(payload): Json<SubmitStoreRequestPayload>,
) -> AppResult<(StatusCode, Json<StoreRequest>)> {
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .redis
        .check_and_increment_rate_limit(&format!("store_request:{ip}"), 10, Duration::from_secs(3600))
        .await?;

    let req = store::create_store_request(
        &state.pool,
        &payload.store_name,
        &payload.owner_name,
        &payload.phone,
        &payload.email,
        &payload.city,
        &payload.note,
    )
    .await?;

    Ok((StatusCode::CREATED, Json(req)))
}

#[derive(Serialize)]
pub struct PublicTaxonomiesResponse {
    pub platforms: Vec<Platform>,
    pub categories: Vec<Category>,
    pub age_ratings: Vec<AgeRating>,
    pub game_modes: Vec<GameMode>,
    pub companies: Vec<Company>,
}

#[derive(Serialize, sqlx::FromRow)]
pub struct PublicStoreSummary {
    pub slug: String,
    pub name_fa: String,
    pub updated_at: chrono::DateTime<chrono::Utc>,
}

/// Lists active, non-expired storefronts for sitemap discovery.
pub async fn list_public_stores(
    State(state): State<AppState>,
) -> AppResult<Json<Vec<PublicStoreSummary>>> {
    let stores = sqlx::query_as::<_, PublicStoreSummary>(
        r#"
        SELECT slug, name_fa, updated_at
        FROM stores
        WHERE is_active = TRUE
          AND (subscription_status = 'active' OR subscription_status = 'trial')
          AND (subscription_expires_at IS NULL OR subscription_expires_at > NOW())
        ORDER BY id ASC
        "#,
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(stores))
}

pub async fn public_taxonomies(
    State(state): State<AppState>,
) -> AppResult<Json<PublicTaxonomiesResponse>> {
    let platforms = taxonomy::list_platforms(&state.pool, &state.redis, true).await?;
    let categories = taxonomy::list_categories(&state.pool, &state.redis, true).await?;
    let age_ratings = taxonomy::list_age_ratings(&state.pool, &state.redis, true).await?;
    let game_modes = taxonomy::list_game_modes(&state.pool, &state.redis, true).await?;
    let companies = taxonomy::list_companies(&state.pool, true).await?;
    Ok(Json(PublicTaxonomiesResponse {
        platforms,
        categories,
        age_ratings,
        game_modes,
        companies,
    }))
}

pub async fn list_store_companies(
    State(state): State<AppState>,
    Path(store_slug): Path<String>,
) -> AppResult<Json<Vec<taxonomy::StoreCompanySummary>>> {
    let store_rec = store::resolve_accessible_public_store(&state.pool, &store_slug).await?;
    let items = taxonomy::list_store_companies(&state.pool, store_rec.id).await?;
    Ok(Json(items))
}

#[derive(Serialize)]
pub struct StoreCompanyDetailResponse {
    pub company: Company,
    pub games: Vec<GameSummary>,
}

pub async fn get_store_company_detail(
    State(state): State<AppState>,
    Path((store_slug, slug)): Path<(String, String)>,
    Query(query): Query<LangQuery>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let store_rec = store::resolve_accessible_public_store(&state.pool, &store_slug).await?;
    let company = taxonomy::get_active_company_by_slug(&state.pool, &slug).await?;
    let lang = query
        .lang
        .as_deref()
        .filter(|l| *l == "fa" || *l == "en")
        .unwrap_or("fa");

    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;
    let mut filter = GameFilterQuery {
        page: 1,
        per_page: 60,
        ..Default::default()
    };
    filter.companies.push(company.slug.clone());
    let (games, _) =
        game::filter_published_games(&state.pool, &filter, lang, guest_sid, Some(store_rec.id))
            .await?;

    Ok((jar, Json(StoreCompanyDetailResponse { company, games })).into_response())
}

pub async fn public_plans(State(state): State<AppState>) -> AppResult<Json<Vec<SubscriptionPlan>>> {
    let plans = store::list_plans(&state.pool, true).await?;
    Ok(Json(plans))
}

// ============================================================================
// 2. Public Storefront (/api/stores/{store}/*)
// ============================================================================

#[derive(Serialize)]
pub struct StoreInfoResponse {
    #[serde(flatten)]
    pub store: PublicStoreInfo,
    pub taxonomies: PublicTaxonomiesResponse,
    pub csrf_token: String,
}

pub async fn get_store_info(
    State(state): State<AppState>,
    Path(store_slug): Path<String>,
    jar: CookieJar,
) -> AppResult<Response> {
    let info = store::get_public_store_info(&state.pool, &state.redis, &store_slug).await?;
    let platforms = taxonomy::list_platforms(&state.pool, &state.redis, true).await?;
    let categories = taxonomy::list_categories(&state.pool, &state.redis, true).await?;
    let age_ratings = taxonomy::list_age_ratings(&state.pool, &state.redis, true).await?;
    let game_modes = taxonomy::list_game_modes(&state.pool, &state.redis, true).await?;
    let companies = taxonomy::list_companies(&state.pool, true).await?;
    let (jar, csrf_token) = ensure_csrf_cookie(jar, state.config.cookie_secure);

    Ok((
        jar,
        Json(StoreInfoResponse {
            store: info,
            taxonomies: PublicTaxonomiesResponse {
                platforms,
                categories,
                age_ratings,
                game_modes,
                companies,
            },
            csrf_token,
        }),
    )
        .into_response())
}

#[derive(Serialize)]
pub struct PaginatedGamesResponse {
    pub items: Vec<GameSummary>,
    pub total_count: i64,
    pub page: i64,
    pub per_page: i64,
    pub total_pages: i64,
}

pub async fn list_store_games(
    State(state): State<AppState>,
    Path(store_slug): Path<String>,
    Query(pairs): Query<Vec<(String, String)>>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let store_rec = store::resolve_accessible_public_store(&state.pool, &store_slug).await?;
    let ws = settings::get_settings(&state.pool, &state.redis).await?;
    if ws.maintenance_mode {
        return Err(AppError::ServiceUnavailable(
            "The platform is temporarily under maintenance".to_string(),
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
        game::filter_published_games(&state.pool, &filter, lang, guest_sid, Some(store_rec.id))
            .await?;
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

#[derive(Serialize)]
pub struct GameDetailResponse {
    pub detail: GameDetail,
    pub related: Vec<GameSummary>,
}

#[derive(Deserialize)]
pub struct LangQuery {
    pub lang: Option<String>,
}

pub async fn get_store_game_detail(
    State(state): State<AppState>,
    Path((store_slug, slug)): Path<(String, String)>,
    Query(query): Query<LangQuery>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let store_rec = store::resolve_accessible_public_store(&state.pool, &store_slug).await?;
    let lang = query
        .lang
        .as_deref()
        .filter(|l| *l == "fa" || *l == "en")
        .unwrap_or("fa");

    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;
    let detail = game::get_published_game_by_slug(
        &state.pool,
        &slug,
        lang,
        guest_sid,
        Some(store_rec.id),
    )
    .await?;
    let related = game::get_related_games(
        &state.pool,
        detail.summary.id,
        lang,
        guest_sid,
        Some(store_rec.id),
        4,
    )
    .await?;

    Ok((jar, Json(GameDetailResponse { detail, related })).into_response())
}

pub async fn like_store_game(
    State(state): State<AppState>,
    Path((store_slug, game_id)): Path<(String, i64)>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    verify_guest_csrf(&jar, &headers)?;
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .redis
        .check_and_increment_rate_limit(&format!("like:{ip}"), 60, Duration::from_secs(60))
        .await?;

    let store_rec = store::resolve_accessible_public_store(&state.pool, &store_slug).await?;
    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, true, true).await?;
    let sid = guest_sid.ok_or(AppError::Forbidden)?;
    let result = like::like_game(&state.pool, sid, store_rec.id, game_id).await?;
    Ok((jar, Json(result)).into_response())
}

pub async fn unlike_store_game(
    State(state): State<AppState>,
    Path((store_slug, game_id)): Path<(String, i64)>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    verify_guest_csrf(&jar, &headers)?;
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .redis
        .check_and_increment_rate_limit(&format!("like:{ip}"), 60, Duration::from_secs(60))
        .await?;

    let store_rec = store::resolve_accessible_public_store(&state.pool, &store_slug).await?;
    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, true).await?;
    let result = match guest_sid {
        Some(sid) => like::unlike_game(&state.pool, sid, store_rec.id, game_id).await?,
        None => like::LikeState {
            game_id,
            store_id: store_rec.id,
            liked: false,
            like_count: 0,
        },
    };
    Ok((jar, Json(result)).into_response())
}

pub async fn list_store_favorites(
    State(state): State<AppState>,
    Path(store_slug): Path<String>,
    Query(query): Query<LangQuery>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let store_rec = store::resolve_accessible_public_store(&state.pool, &store_slug).await?;
    let lang = query
        .lang
        .as_deref()
        .filter(|l| *l == "fa" || *l == "en")
        .unwrap_or("fa");

    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;
    let items = match guest_sid {
        Some(sid) => like::list_favorites(&state.pool, sid, store_rec.id, lang).await?,
        None => Vec::new(),
    };
    Ok((jar, Json(items)).into_response())
}

// ============================================================================
// 3. Authentication & Password Recovery
// ============================================================================

#[derive(Deserialize)]
pub struct AdminLoginPayload {
    pub username: String,
    pub password: String,
}

#[derive(Serialize)]
pub struct AdminSessionResponse {
    pub id: i64,
    pub username: String,
    pub email: Option<String>,
    pub role: String,
    pub store_id: Option<i64>,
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
        .redis
        .check_and_increment_rate_limit(&format!("admin_login:{ip}"), 20, Duration::from_secs(60))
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
            id: auth.admin_id,
            username: auth.username.clone(),
            email: auth.email.clone(),
            role: auth.role.as_str().to_string(),
            store_id: auth.store_id,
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
    let auth = require_authenticated(&state, &jar).await?;
    verify_admin_csrf_header(&auth, &headers)?;
    admin_svc::logout_admin(&state.pool, &auth).await?;
    let cleared = clear_cookie(ADMIN_COOKIE_NAME, state.config.cookie_secure);
    Ok((jar.add(cleared), Json(serde_json::json!({ "ok": true }))).into_response())
}

pub async fn admin_me(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<AdminSessionResponse>> {
    let auth = require_authenticated(&state, &jar).await?;
    Ok(Json(AdminSessionResponse {
        id: auth.admin_id,
        username: auth.username.clone(),
        email: auth.email.clone(),
        role: auth.role.as_str().to_string(),
        store_id: auth.store_id,
        is_super_admin: auth.is_super_admin(),
        csrf_token: auth.csrf_token,
    }))
}

#[derive(Deserialize)]
pub struct ChangePasswordPayload {
    pub current_password: String,
    pub new_password: String,
}

pub async fn change_password(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<ChangePasswordPayload>,
) -> AppResult<Json<Value>> {
    let auth = require_authenticated(&state, &jar).await?;
    verify_admin_csrf_header(&auth, &headers)?;
    email_otp::change_own_password(
        &state.pool,
        auth.admin_id,
        auth.session_id,
        &payload.current_password,
        &payload.new_password,
    )
    .await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct ForgotPasswordPayload {
    pub email: String,
}

pub async fn forgot_password(
    State(state): State<AppState>,
    peer: Option<ConnectInfo<SocketAddr>>,
    headers: HeaderMap,
    Json(payload): Json<ForgotPasswordPayload>,
) -> AppResult<Json<Value>> {
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .redis
        .check_and_increment_rate_limit(
            &format!("forgot_pw:{ip}"),
            10,
            Duration::from_secs(3600),
        )
        .await?;

    let _ = email_otp::request_password_reset_otp(
        &state.pool,
        &state.config,
        state.email_sender.as_ref(),
        &payload.email,
    )
    .await?;

    Ok(Json(serde_json::json!({
        "ok": true,
        "message": "If an account with that email exists, a 6-digit verification code has been sent."
    })))
}

#[derive(Deserialize)]
pub struct ResetPasswordPayload {
    pub email: String,
    pub otp: String,
    pub new_password: String,
}

pub async fn reset_password(
    State(state): State<AppState>,
    peer: Option<ConnectInfo<SocketAddr>>,
    headers: HeaderMap,
    Json(payload): Json<ResetPasswordPayload>,
) -> AppResult<Json<Value>> {
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .redis
        .check_and_increment_rate_limit(
            &format!("reset_pw:{ip}"),
            15,
            Duration::from_secs(900),
        )
        .await?;

    email_otp::verify_and_reset_password(
        &state.pool,
        &state.config,
        &payload.email,
        &payload.otp,
        &payload.new_password,
    )
    .await?;

    Ok(Json(serde_json::json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct EmailOtpRequestPayload {
    pub email: String,
}

pub async fn email_otp_request(
    State(state): State<AppState>,
    peer: Option<ConnectInfo<SocketAddr>>,
    headers: HeaderMap,
    Json(payload): Json<EmailOtpRequestPayload>,
) -> AppResult<Json<Value>> {
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .redis
        .check_and_increment_rate_limit(
            &format!("email_otp_req:{ip}"),
            10,
            Duration::from_secs(3600),
        )
        .await?;

    email_otp::request_email_login_otp(
        &state.pool,
        &state.config,
        state.email_sender.as_ref(),
        &payload.email,
    )
    .await?;

    Ok(Json(serde_json::json!({
        "ok": true,
        "message": "A 6-digit verification code has been sent to your email."
    })))
}

#[derive(Deserialize)]
pub struct EmailOtpVerifyPayload {
    pub email: String,
    pub otp: String,
}

pub async fn email_otp_verify(
    State(state): State<AppState>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<EmailOtpVerifyPayload>,
) -> AppResult<Response> {
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .redis
        .check_and_increment_rate_limit(
            &format!("email_otp_verify:{ip}"),
            15,
            Duration::from_secs(900),
        )
        .await?;

    let (auth, raw_token, is_new_account) = email_otp::verify_email_login_otp(
        &state.pool,
        &state.config,
        &payload.email,
        &payload.otp,
    )
    .await?;

    let cookie = build_auth_cookie(
        ADMIN_COOKIE_NAME,
        raw_token,
        state.config.admin_session_max_hours * 3600,
        state.config.cookie_secure,
    );
    Ok((
        jar.add(cookie),
        Json(serde_json::json!({
            "id": auth.admin_id,
            "username": auth.username,
            "email": auth.email,
            "role": auth.role.as_str(),
            "store_id": auth.store_id,
            "is_super_admin": auth.is_super_admin(),
            "csrf_token": auth.csrf_token,
            "is_new_account": is_new_account,
        })),
    )
        .into_response())
}

// ============================================================================
// 4. Store Owner Panel (/api/store/*)
// ============================================================================

pub async fn store_dashboard(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<store::StoreDashboard>> {
    let (_auth, store_id) = require_store_owner(&state, &jar).await?;
    let dash = store::get_store_dashboard(&state.pool, store_id).await?;
    Ok(Json(dash))
}

#[derive(Serialize)]
pub struct StoreBillingResponse {
    pub payments: Vec<SubscriptionPayment>,
    pub history: Vec<SubscriptionHistory>,
}

pub async fn store_billing(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<StoreBillingResponse>> {
    let (_auth, store_id) = require_store_owner(&state, &jar).await?;
    let (payments, history) = store::get_store_billing(&state.pool, store_id).await?;
    Ok(Json(StoreBillingResponse { payments, history }))
}

#[derive(Deserialize)]
pub struct CheckoutOrderPayload {
    pub plan_id: i64,
}

pub async fn store_billing_checkout(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<CheckoutOrderPayload>,
) -> AppResult<Json<store::CheckoutOrderResponse>> {
    let (auth, store_id) = require_store_owner(&state, &jar).await?;
    verify_admin_csrf_header(&auth, &headers)?;
    let order = store::create_checkout_order(
        &state.pool,
        &state.config,
        &auth,
        store_id,
        payload.plan_id,
    )
    .await?;
    Ok(Json(order))
}

pub async fn store_billing_get_order(
    State(state): State<AppState>,
    jar: CookieJar,
    Path(authority): Path<String>,
) -> AppResult<Json<store::CheckoutOrderResponse>> {
    let (_auth, store_id) = require_store_owner(&state, &jar).await?;
    let order = store::get_checkout_order(&state.pool, store_id, &authority).await?;
    Ok(Json(order))
}

#[derive(Deserialize)]
pub struct VerifyCheckoutPayload {
    pub authority: String,
    pub action: String,
}

pub async fn store_billing_verify(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<VerifyCheckoutPayload>,
) -> AppResult<Json<store::CheckoutOrderResponse>> {
    let (auth, store_id) = require_store_owner(&state, &jar).await?;
    verify_admin_csrf_header(&auth, &headers)?;
    let order = store::verify_checkout_order(
        &state.pool,
        &state.config,
        &state.redis,
        &auth,
        store_id,
        &payload.authority,
        &payload.action,
    )
    .await?;
    Ok(Json(order))
}

#[derive(Deserialize)]
pub struct SearchQuery {
    pub q: Option<String>,
}

pub async fn store_owner_list_games(
    State(state): State<AppState>,
    Query(query): Query<SearchQuery>,
    jar: CookieJar,
) -> AppResult<Json<Vec<StoreGameItem>>> {
    let (_auth, store_id) = require_store_owner(&state, &jar).await?;
    let items = store::list_store_games(&state.pool, store_id, query.q.as_deref()).await?;
    Ok(Json(items))
}

#[derive(Deserialize)]
pub struct UpsertStoreGamePayload {
    pub is_available: bool,
    pub has_ps4: bool,
    pub has_ps5: bool,
}

pub async fn store_owner_upsert_game(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<UpsertStoreGamePayload>,
) -> AppResult<Json<StoreGameItem>> {
    let (auth, store_id) = require_store_owner(&state, &jar).await?;
    verify_admin_csrf_header(&auth, &headers)?;
    let item = store::upsert_store_game(
        &state.pool,
        &auth,
        store_id,
        game_id,
        payload.is_available,
        payload.has_ps4,
        payload.has_ps5,
    )
    .await?;
    Ok(Json(item))
}

#[derive(Serialize)]
pub struct StoreCustomizationResponse {
    pub customization: StoreCustomization,
    pub entitlements: PlanEntitlements,
}

pub async fn store_owner_get_customization(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<StoreCustomizationResponse>> {
    let (_auth, store_id) = require_store_owner(&state, &jar).await?;
    let (customization, entitlements) =
        store::get_store_customization(&state.pool, store_id).await?;
    Ok(Json(StoreCustomizationResponse {
        customization,
        entitlements,
    }))
}

#[derive(Deserialize)]
pub struct UpdateCustomizationPayload {
    pub theme_preset: Option<String>,
    pub primary_color: Option<String>,
    pub accent_color: Option<String>,
    pub hero_title_fa: Option<String>,
    pub hero_title_en: Option<String>,
    pub hero_subtitle_fa: Option<String>,
    pub hero_subtitle_en: Option<String>,
    pub section_config: Option<Value>,
    pub social_links: Option<Value>,
}

pub async fn store_owner_update_customization(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<UpdateCustomizationPayload>,
) -> AppResult<Json<StoreCustomization>> {
    let (auth, store_id) = require_store_owner(&state, &jar).await?;
    verify_admin_csrf_header(&auth, &headers)?;
    let updated = store::update_store_customization(
        &state.pool,
        &state.redis,
        &auth,
        store_id,
        store::UpdateCustomizationInput {
            theme_preset: payload.theme_preset,
            primary_color: payload.primary_color,
            accent_color: payload.accent_color,
            hero_title_fa: payload.hero_title_fa,
            hero_title_en: payload.hero_title_en,
            hero_subtitle_fa: payload.hero_subtitle_fa,
            hero_subtitle_en: payload.hero_subtitle_en,
            section_config: payload.section_config,
            social_links: payload.social_links,
        },
    )
    .await?;
    Ok(Json(updated))
}

pub async fn store_owner_upload_banner(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> AppResult<Json<StoreCustomization>> {
    let (auth, store_id) = require_store_owner(&state, &jar).await?;
    verify_admin_csrf_header(&auth, &headers)?;

    let mut file_bytes: Option<(String, Option<String>, Vec<u8>)> = None;
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::Validation(format!("Invalid multipart payload: {e}")))?
    {
        if field.name() == Some("file") {
            let filename = field.file_name().unwrap_or("banner.png").to_string();
            let ct = field.content_type().map(|s| s.to_string());
            let data = read_field_bounded(field, state.config.max_image_bytes).await?;
            if !data.is_empty() {
                file_bytes = Some((filename, ct, data));
            }
        }
    }

    let (filename, ct, bytes) =
        file_bytes.ok_or_else(|| AppError::Validation("Banner image file is required".to_string()))?;

    let saved = state
        .media_storage
        .save(
            "stores/banners",
            &filename,
            ct.as_deref(),
            &bytes,
            state.config.max_image_bytes,
            UploadKind::Image,
        )
        .await?;

    let updated = store::update_store_banner(
        &state.pool,
        &state.redis,
        &auth,
        store_id,
        &saved.relative_path,
    )
    .await?;
    Ok(Json(updated))
}

pub async fn store_owner_upload_logo(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    mut multipart: Multipart,
) -> AppResult<Json<serde_json::Value>> {
    let (auth, store_id) = require_store_owner(&state, &jar).await?;
    verify_admin_csrf_header(&auth, &headers)?;

    let mut file_bytes: Option<(String, Option<String>, Vec<u8>)> = None;
    while let Some(field) = multipart
        .next_field()
        .await
        .map_err(|e| AppError::Validation(format!("Invalid multipart payload: {e}")))?
    {
        if field.name() == Some("file") {
            let filename = field.file_name().unwrap_or("logo.png").to_string();
            let ct = field.content_type().map(|s| s.to_string());
            let data = read_field_bounded(field, state.config.max_image_bytes).await?;
            if !data.is_empty() {
                file_bytes = Some((filename, ct, data));
            }
        }
    }

    let (filename, ct, bytes) =
        file_bytes.ok_or_else(|| AppError::Validation("Logo image file is required".to_string()))?;

    let saved = state
        .media_storage
        .save(
            "stores/logos",
            &filename,
            ct.as_deref(),
            &bytes,
            state.config.max_image_bytes,
            UploadKind::Image,
        )
        .await?;

    let logo_path = store::update_store_logo(
        &state.pool,
        &state.redis,
        &auth,
        store_id,
        &saved.relative_path,
    )
    .await?;
    Ok(Json(serde_json::json!({ "logo_path": logo_path })))
}

pub async fn store_owner_list_design_requests(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<Vec<CustomDesignRequest>>> {
    let (_auth, store_id) = require_store_owner(&state, &jar).await?;
    let items = store::list_store_design_requests(&state.pool, store_id).await?;
    Ok(Json(items))
}

#[derive(Deserialize)]
pub struct CreateDesignRequestPayload {
    pub title: String,
    pub description: String,
    pub reference_url: Option<String>,
    pub requested_sections: Option<Value>,
}

pub async fn store_owner_create_design_request(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<CreateDesignRequestPayload>,
) -> AppResult<(StatusCode, Json<CustomDesignRequest>)> {
    let (auth, store_id) = require_store_owner(&state, &jar).await?;
    verify_admin_csrf_header(&auth, &headers)?;
    let created = store::create_design_request(
        &state.pool,
        &auth,
        store_id,
        &payload.title,
        &payload.description,
        payload.reference_url.as_deref(),
        payload.requested_sections,
    )
    .await?;
    Ok((StatusCode::CREATED, Json(created)))
}

// ============================================================================
// 5. Platform Admin Panel (/api/admin/*)
// ============================================================================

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
    let _admin = require_platform_admin(&state, &jar).await?;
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

pub async fn admin_list_games(
    State(state): State<AppState>,
    Query(query): Query<AdminGamesQuery>,
    jar: CookieJar,
) -> AppResult<Json<PaginatedGamesResponse>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    let page = query.page.unwrap_or(1).max(1);
    let per_page = 50;
    let (items, total_count) = game::list_admin_games(
        &state.pool,
        query.status.as_deref(),
        query.q.as_deref(),
        page,
        per_page,
    )
    .await?;
    let total_pages = ((total_count + per_page - 1) / per_page).max(1);
    Ok(Json(PaginatedGamesResponse {
        items,
        total_count,
        page,
        per_page,
        total_pages,
    }))
}

#[derive(Deserialize)]
pub struct AdminWriteGamePayload {
    pub slug: Option<String>,
    pub title_en: String,
    pub description_en: String,
    pub title_fa: String,
    pub description_fa: String,
    pub ps4_cover_path: Option<String>,
    pub ps5_cover_path: Option<String>,
    pub age_rating_id: Option<i64>,
    pub company_id: Option<i64>,
    pub release_date: Option<String>,
    pub status: Option<String>,
    pub is_featured: Option<bool>,
    pub platform_ids: Vec<i64>,
    #[serde(default)]
    pub category_ids: Vec<i64>,
    #[serde(default)]
    pub game_mode_ids: Vec<i64>,
}

pub async fn admin_list_companies(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<Vec<Company>>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    let items = taxonomy::list_companies(&state.pool, false).await?;
    Ok(Json(items))
}

#[derive(Deserialize)]
pub struct AdminCompanyPayload {
    pub slug: String,
    pub name_fa: String,
    pub name_en: String,
    #[serde(default)]
    pub description_fa: String,
    #[serde(default)]
    pub description_en: String,
    #[serde(default)]
    pub display_order: i32,
    #[serde(default = "default_true")]
    pub is_active: bool,
}

pub async fn admin_create_company(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AdminCompanyPayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let id = taxonomy::create_company(
        &state.pool,
        &admin,
        &payload.slug,
        &payload.name_fa,
        &payload.name_en,
        &payload.description_fa,
        &payload.description_en,
        payload.display_order,
    )
    .await?;
    Ok(Json(serde_json::json!({ "id": id })))
}

pub async fn admin_update_company(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AdminCompanyPayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    taxonomy::update_company(
        &state.pool,
        &admin,
        id,
        &payload.slug,
        &payload.name_fa,
        &payload.name_en,
        &payload.description_fa,
        &payload.description_en,
        payload.is_active,
        payload.display_order,
    )
    .await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn admin_create_game(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AdminWriteGamePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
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
            ps4_cover_path: payload.ps4_cover_path,
            ps5_cover_path: payload.ps5_cover_path,
            age_rating_id: payload.age_rating_id,
            company_id: payload.company_id,
            release_date: payload.release_date,
            status,
            is_featured: payload.is_featured.unwrap_or(false),
            platform_ids: payload.platform_ids,
            category_ids: payload.category_ids,
            game_mode_ids: payload.game_mode_ids,
        },
    )
    .await?;
    let detail = game::get_admin_game_by_id(&state.pool, id).await?;
    Ok(Json(serde_json::json!({ "id": id, "slug": detail.summary.slug })))
}

pub async fn admin_update_game(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AdminWriteGamePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let status = match payload.status.as_deref().unwrap_or("draft") {
        "published" => GameStatus::Published,
        "archived" => GameStatus::Archived,
        _ => GameStatus::Draft,
    };
    game::update_game(
        &state.pool,
        &admin,
        game_id,
        game::GameWriteInput {
            slug: payload.slug.unwrap_or_default(),
            title_fa: payload.title_fa,
            description_fa: payload.description_fa,
            title_en: payload.title_en,
            description_en: payload.description_en,
            ps4_cover_path: payload.ps4_cover_path,
            ps5_cover_path: payload.ps5_cover_path,
            age_rating_id: payload.age_rating_id,
            company_id: payload.company_id,
            release_date: payload.release_date,
            status,
            is_featured: payload.is_featured.unwrap_or(false),
            platform_ids: payload.platform_ids,
            category_ids: payload.category_ids,
            game_mode_ids: payload.game_mode_ids,
        },
    )
    .await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn admin_get_game(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
) -> AppResult<Json<GameDetail>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    let detail = game::get_admin_game_by_id(&state.pool, game_id).await?;
    Ok(Json(detail))
}

pub async fn delete_game(
    State(state): State<AppState>,
    Path(game_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Json<Value>> {
    let admin = require_super_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    game::delete_game_permanently(&state.pool, state.media_storage.as_ref(), &admin, game_id)
        .await?;
    Ok(Json(serde_json::json!({ "deleted": true })))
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
    let admin = require_platform_admin(&state, &jar).await?;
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
            "media_type" => media_type = field.text().await.unwrap_or_default(),
            "source_type" => source_type = field.text().await.unwrap_or_default(),
            "external_url" => external_url = field.text().await.unwrap_or_default(),
            "title" => title = field.text().await.unwrap_or_default(),
            "alt_text" => alt_text = field.text().await.unwrap_or_default(),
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
        let id =
            game::add_external_video(&state.pool, &admin, game_id, &external_url, &title, None)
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

    let saved = state
        .media_storage
        .save(subdir, &filename, ct.as_deref(), &bytes, max_bytes, kind)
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
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    game::reorder_media(&state.pool, &admin, game_id, &payload.ordered_ids).await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn delete_media(
    State(state): State<AppState>,
    Path(media_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    game::delete_media(&state.pool, state.media_storage.as_ref(), &admin, media_id).await?;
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
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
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
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let is_featured = game::toggle_game_featured(&state.pool, &admin, game_id).await?;
    Ok(Json(serde_json::json!({ "is_featured": is_featured })))
}

// --- Taxonomies ---

pub async fn admin_list_categories(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<Vec<Category>>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    Ok(Json(taxonomy::list_categories(&state.pool, &state.redis, false).await?))
}

#[derive(Deserialize)]
pub struct CategoryWritePayload {
    pub slug: String,
    pub name_fa: String,
    #[serde(default)]
    pub description_fa: String,
    pub name_en: String,
    #[serde(default)]
    pub description_en: String,
    pub image_path: Option<String>,
    #[serde(default)]
    pub display_order: i64,
    #[serde(default = "default_true")]
    pub is_active: bool,
}

fn default_true() -> bool {
    true
}

pub async fn admin_create_category(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<CategoryWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let id = taxonomy::create_category(
        &state.pool,
        &state.redis,
        &admin,
        &payload.slug,
        &payload.name_fa,
        &payload.description_fa,
        &payload.name_en,
        &payload.description_en,
        payload.image_path,
        payload.display_order,
        payload.is_active,
    )
    .await?;
    Ok(Json(serde_json::json!({ "id": id })))
}

pub async fn admin_update_category(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<CategoryWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    taxonomy::update_category(
        &state.pool,
        &state.redis,
        &admin,
        id,
        &payload.slug,
        &payload.name_fa,
        &payload.description_fa,
        &payload.name_en,
        &payload.description_en,
        payload.image_path,
        payload.display_order,
        payload.is_active,
    )
    .await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn admin_list_age_ratings(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<Vec<AgeRating>>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    Ok(Json(taxonomy::list_age_ratings(&state.pool, &state.redis, false).await?))
}

#[derive(Deserialize)]
pub struct AgeRatingWritePayload {
    #[serde(default)]
    pub code: String,
    pub label: String,
    pub minimum_age: Option<i64>,
    #[serde(default)]
    pub display_order: i64,
    #[serde(default = "default_true")]
    pub is_active: bool,
}

pub async fn admin_create_age_rating(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AgeRatingWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let id = taxonomy::create_age_rating(
        &state.pool,
        &state.redis,
        &admin,
        &payload.code,
        &payload.label,
        payload.minimum_age,
        payload.display_order,
    )
    .await?;
    Ok(Json(serde_json::json!({ "id": id })))
}

pub async fn admin_update_age_rating(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AgeRatingWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    taxonomy::update_age_rating(
        &state.pool,
        &state.redis,
        &admin,
        id,
        &payload.label,
        payload.minimum_age,
        payload.is_active,
        payload.display_order,
    )
    .await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn admin_list_game_modes(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<Vec<GameMode>>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    Ok(Json(taxonomy::list_game_modes(&state.pool, &state.redis, false).await?))
}

#[derive(Deserialize)]
pub struct GameModeWritePayload {
    #[serde(default)]
    pub code: String,
    pub name_fa: String,
    pub name_en: String,
    #[serde(default)]
    pub display_order: i64,
    #[serde(default = "default_true")]
    pub is_active: bool,
}

pub async fn admin_create_game_mode(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<GameModeWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let id = taxonomy::create_game_mode(
        &state.pool,
        &state.redis,
        &admin,
        &payload.code,
        &payload.name_fa,
        &payload.name_en,
        payload.display_order,
    )
    .await?;
    Ok(Json(serde_json::json!({ "id": id })))
}

pub async fn admin_update_game_mode(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<GameModeWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    taxonomy::update_game_mode(
        &state.pool,
        &state.redis,
        &admin,
        id,
        &payload.name_fa,
        &payload.name_en,
        payload.is_active,
        payload.display_order,
    )
    .await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

pub async fn admin_list_platforms(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<Vec<Platform>>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    Ok(Json(taxonomy::list_platforms(&state.pool, &state.redis, false).await?))
}

#[derive(Deserialize)]
pub struct PlatformWritePayload {
    #[serde(default)]
    pub code: String,
    pub name: String,
    #[serde(default)]
    pub display_order: i64,
    #[serde(default = "default_true")]
    pub is_active: bool,
}

pub async fn admin_create_platform(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<PlatformWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_super_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let id = taxonomy::create_platform(
        &state.pool,
        &state.redis,
        &admin,
        &payload.code,
        &payload.name,
        payload.display_order,
    )
    .await?;
    Ok(Json(serde_json::json!({ "id": id })))
}

pub async fn admin_update_platform(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<PlatformWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_super_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    taxonomy::update_platform(
        &state.pool,
        &state.redis,
        &admin,
        id,
        &payload.name,
        payload.is_active,
        payload.display_order,
    )
    .await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

// --- Stores, Billing & Plans ---

pub async fn admin_list_stores(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<Vec<Store>>> {
    let admin = require_platform_admin(&state, &jar).await?;
    let stores = store::list_stores(&state.pool, &admin).await?;
    Ok(Json(stores))
}

#[derive(Deserialize)]
pub struct AdminCreateStorePayload {
    pub slug: String,
    pub name_fa: String,
    pub name_en: String,
    pub plan_id: i64,
    pub owner_email: String,
    pub owner_password: String,
    pub owner_username: Option<String>,
    #[serde(default)]
    pub payment_method: String,
    #[serde(default)]
    pub reference_code: String,
    #[serde(default)]
    pub note: String,
}

pub async fn admin_create_store(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AdminCreateStorePayload>,
) -> AppResult<(StatusCode, Json<Store>)> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let created = store::create_store(
        &state.pool,
        &admin,
        store::CreateStoreInput {
            slug: payload.slug,
            name_fa: payload.name_fa,
            name_en: payload.name_en,
            plan_id: payload.plan_id,
            owner_email: payload.owner_email,
            owner_password: payload.owner_password,
            owner_username: payload.owner_username,
            payment_method: payload.payment_method,
            reference_code: payload.reference_code,
            note: payload.note,
        },
    )
    .await?;
    Ok((StatusCode::CREATED, Json(created)))
}

#[derive(Deserialize)]
pub struct AdminRenewStorePayload {
    pub plan_id: i64,
    pub idempotency_key: String,
    pub amount_toman: Option<i64>,
    pub duration_days: Option<i32>,
    #[serde(default)]
    pub payment_method: String,
    #[serde(default)]
    pub reference_code: String,
    #[serde(default)]
    pub note: String,
}

pub async fn admin_renew_store(
    State(state): State<AppState>,
    Path(store_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AdminRenewStorePayload>,
) -> AppResult<Json<Store>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let updated = store::renew_store_subscription(
        &state.pool,
        &state.redis,
        &admin,
        store_id,
        store::RenewStoreInput {
            plan_id: payload.plan_id,
            idempotency_key: payload.idempotency_key,
            amount_toman: payload.amount_toman,
            duration_days: payload.duration_days,
            payment_method: payload.payment_method,
            reference_code: payload.reference_code,
            note: payload.note,
        },
    )
    .await?;
    Ok(Json(updated))
}

#[derive(Deserialize)]
pub struct AdminUpdateStoreStatusPayload {
    pub is_active: bool,
    pub subscription_status: String,
}

pub async fn admin_update_store_status(
    State(state): State<AppState>,
    Path(store_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<AdminUpdateStoreStatusPayload>,
) -> AppResult<Json<Store>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let updated = store::update_store_status(
        &state.pool,
        &state.redis,
        &admin,
        store_id,
        payload.is_active,
        &payload.subscription_status,
    )
    .await?;
    Ok(Json(updated))
}

pub async fn admin_store_billing(
    State(state): State<AppState>,
    Path(store_id): Path<i64>,
    jar: CookieJar,
) -> AppResult<Json<StoreBillingResponse>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    let (payments, history) = store::get_store_billing(&state.pool, store_id).await?;
    Ok(Json(StoreBillingResponse { payments, history }))
}

pub async fn admin_list_plans(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<Vec<SubscriptionPlan>>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    Ok(Json(store::list_plans(&state.pool, false).await?))
}

#[derive(Deserialize)]
pub struct PlanWritePayload {
    #[serde(default)]
    pub code: String,
    pub name_fa: String,
    pub name_en: String,
    pub duration_days: i32,
    pub price_toman: i64,
    #[serde(default = "default_true")]
    pub is_active: bool,
    pub customization_tier: String,
    #[serde(default)]
    pub allow_theme_colors: bool,
    #[serde(default)]
    pub allow_custom_banner: bool,
    #[serde(default)]
    pub allow_section_layout: bool,
    #[serde(default)]
    pub allow_custom_design_request: bool,
}

pub async fn admin_create_plan(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<PlanWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_super_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let id = store::create_plan(
        &state.pool,
        &admin,
        store::PlanWriteInput {
            code: payload.code,
            name_fa: payload.name_fa,
            name_en: payload.name_en,
            duration_days: payload.duration_days,
            price_toman: payload.price_toman,
            is_active: payload.is_active,
            customization_tier: payload.customization_tier,
            allow_theme_colors: payload.allow_theme_colors,
            allow_custom_banner: payload.allow_custom_banner,
            allow_section_layout: payload.allow_section_layout,
            allow_custom_design_request: payload.allow_custom_design_request,
        },
    )
    .await?;
    Ok(Json(serde_json::json!({ "id": id })))
}

pub async fn admin_update_plan(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<PlanWritePayload>,
) -> AppResult<Json<Value>> {
    let admin = require_super_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    store::update_plan(
        &state.pool,
        &admin,
        id,
        store::PlanWriteInput {
            code: payload.code,
            name_fa: payload.name_fa,
            name_en: payload.name_en,
            duration_days: payload.duration_days,
            price_toman: payload.price_toman,
            is_active: payload.is_active,
            customization_tier: payload.customization_tier,
            allow_theme_colors: payload.allow_theme_colors,
            allow_custom_banner: payload.allow_custom_banner,
            allow_section_layout: payload.allow_section_layout,
            allow_custom_design_request: payload.allow_custom_design_request,
        },
    )
    .await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

// --- Requests, Admins, Activity & Settings ---

#[derive(Deserialize)]
pub struct StatusFilterQuery {
    pub status: Option<String>,
}

pub async fn admin_list_store_requests(
    State(state): State<AppState>,
    Query(query): Query<StatusFilterQuery>,
    jar: CookieJar,
) -> AppResult<Json<Vec<StoreRequest>>> {
    let admin = require_platform_admin(&state, &jar).await?;
    let items =
        store::list_admin_store_requests(&state.pool, &admin, query.status.as_deref()).await?;
    Ok(Json(items))
}

#[derive(Deserialize)]
pub struct ReviewStoreRequestPayload {
    pub status: String,
}

pub async fn admin_review_store_request(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<ReviewStoreRequestPayload>,
) -> AppResult<Json<StoreRequest>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let updated =
        store::review_admin_store_request(&state.pool, &admin, id, &payload.status).await?;
    Ok(Json(updated))
}

pub async fn admin_list_design_requests(
    State(state): State<AppState>,
    Query(query): Query<StatusFilterQuery>,
    jar: CookieJar,
) -> AppResult<Json<Vec<CustomDesignRequest>>> {
    let admin = require_platform_admin(&state, &jar).await?;
    let items =
        store::list_admin_design_requests(&state.pool, &admin, query.status.as_deref()).await?;
    Ok(Json(items))
}

#[derive(Deserialize)]
pub struct ReviewDesignRequestPayload {
    pub status: String,
    #[serde(default)]
    pub admin_note: String,
}

pub async fn admin_review_design_request(
    State(state): State<AppState>,
    Path(id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<ReviewDesignRequestPayload>,
) -> AppResult<Json<CustomDesignRequest>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let updated = store::review_admin_design_request(
        &state.pool,
        &admin,
        id,
        &payload.status,
        &payload.admin_note,
    )
    .await?;
    Ok(Json(updated))
}

pub async fn admin_list_admins(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<Vec<AdminUser>>> {
    let admin = require_super_admin(&state, &jar).await?;
    Ok(Json(admin_svc::list_admins(&state.pool, &admin).await?))
}

#[derive(Deserialize)]
pub struct CreateAdminPayload {
    pub username: String,
    pub email: Option<String>,
    pub password: String,
    pub role: String,
    pub store_id: Option<i64>,
}

pub async fn admin_create_admin(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<CreateAdminPayload>,
) -> AppResult<Json<Value>> {
    let admin = require_super_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let role = RoleCode::from_str(&payload.role)
        .ok_or_else(|| AppError::Validation("Invalid role".to_string()))?;
    let id = admin_svc::create_admin(
        &state.pool,
        &admin,
        &payload.username,
        payload.email.as_deref(),
        &payload.password,
        role,
        payload.store_id,
    )
    .await?;
    Ok(Json(serde_json::json!({ "id": id })))
}

#[derive(Deserialize)]
pub struct UpdateAdminPayload {
    pub role: String,
    pub is_active: bool,
    pub password: Option<String>,
}

pub async fn admin_update_admin(
    State(state): State<AppState>,
    Path(target_id): Path<i64>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<UpdateAdminPayload>,
) -> AppResult<Json<Value>> {
    let admin = require_super_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let role = RoleCode::from_str(&payload.role)
        .ok_or_else(|| AppError::Validation("Invalid role".to_string()))?;
    admin_svc::update_admin(
        &state.pool,
        &admin,
        target_id,
        role,
        payload.is_active,
        payload.password.as_deref(),
    )
    .await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct ActivityQuery {
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Serialize)]
pub struct ActivityResponse {
    pub items: Vec<AdminActivityLog>,
    pub total: i64,
}

pub async fn admin_activity_logs(
    State(state): State<AppState>,
    Query(query): Query<ActivityQuery>,
    jar: CookieJar,
) -> AppResult<Json<ActivityResponse>> {
    let _admin = require_super_admin(&state, &jar).await?;
    let limit = query.limit.unwrap_or(50).clamp(1, 200);
    let offset = query.offset.unwrap_or(0).max(0);
    let (items, total) = activity::list_recent_logs(&state.pool, limit, offset).await?;
    Ok(Json(ActivityResponse { items, total }))
}

pub async fn admin_get_settings(
    State(state): State<AppState>,
    jar: CookieJar,
) -> AppResult<Json<WebsiteSettings>> {
    let _admin = require_platform_admin(&state, &jar).await?;
    Ok(Json(settings::get_settings(&state.pool, &state.redis).await?))
}

pub async fn admin_update_settings(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let admin = require_platform_admin(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;
    let updates: Vec<(String, String)> = payload.into_iter().collect();
    settings::update_settings(&state.pool, &state.redis, &admin, &updates).await?;
    Ok(Json(serde_json::json!({ "ok": true })))
}

#[derive(Deserialize)]
pub struct StoreOnboardingPayload {
    pub store_name: String,
    pub phone: String,
}

#[derive(Serialize)]
pub struct StoreOnboardingResponse {
    pub id: i64,
    pub slug: String,
    pub name_fa: String,
    pub subscription_expires_at: chrono::DateTime<chrono::Utc>,
}

/// Self-serve onboarding: creates a 7-day free trial store for a store_owner with no store yet.
pub async fn store_onboarding(
    State(state): State<AppState>,
    jar: CookieJar,
    headers: HeaderMap,
    Json(payload): Json<StoreOnboardingPayload>,
) -> AppResult<(StatusCode, Json<StoreOnboardingResponse>)> {
    let admin = require_authenticated(&state, &jar).await?;
    verify_admin_csrf_header(&admin, &headers)?;

    if admin.role != RoleCode::StoreOwner {
        return Err(AppError::Forbidden);
    }
    if admin.store_id.is_some() {
        return Err(AppError::Conflict("Store already created for this account".to_string()));
    }

    let store_name = payload.store_name.trim();
    if store_name.is_empty() || store_name.chars().count() > 120 {
        return Err(AppError::Validation("Store name must be between 1 and 120 characters".to_string()));
    }
    let phone = payload.phone.trim();
    let phone_digits = phone.chars().filter(|c| c.is_ascii_digit()).count();
    if phone_digits < 8 || phone.len() > 32 {
        return Err(AppError::Validation("Valid phone number is required".to_string()));
    }

    let email = admin.email.clone().unwrap_or_else(|| format!("{}@local", admin.username));
    let raw_prefix: String = email
        .split('@')
        .next()
        .unwrap_or("store")
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_lowercase())
        .take(18)
        .collect();
    let base_slug = if raw_prefix.len() >= 3 { raw_prefix } else { "store".to_string() };
    let suffix: String = crate::auth::generate_token()
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .map(|c| c.to_ascii_lowercase())
        .take(6)
        .collect();
    let slug = format!("{base_slug}-{suffix}");

    let now = chrono::Utc::now();
    let expires_at = now + chrono::Duration::days(7);

    let mut tx = state.pool.begin().await?;

    let plan_id: Option<i64> = sqlx::query_scalar(
        "SELECT id FROM subscription_plans WHERE is_active = TRUE ORDER BY price_toman ASC, id ASC LIMIT 1",
    )
    .fetch_optional(&mut *tx)
    .await?;

    let store_id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO stores (
            slug, name_fa, name_en, is_active, current_plan_id,
            subscription_status, subscription_starts_at, subscription_expires_at,
            created_at, updated_at
        )
        VALUES ($1, $2, $3, TRUE, $4, 'active', $5, $6, $5, $5)
        RETURNING id
        "#,
    )
    .bind(&slug)
    .bind(store_name)
    .bind(&slug)
    .bind(plan_id)
    .bind(now)
    .bind(expires_at)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query("INSERT INTO store_customizations (store_id, updated_at) VALUES ($1, NOW())")
        .bind(store_id)
        .execute(&mut *tx)
        .await?;

    let updated_rows = sqlx::query(
        "UPDATE administrators SET store_id = $1, updated_at = NOW() WHERE id = $2 AND store_id IS NULL",
    )
    .bind(store_id)
    .bind(admin.admin_id)
    .execute(&mut *tx)
    .await?
    .rows_affected();

    if updated_rows == 0 {
        return Err(AppError::Conflict("Store already created for this account".to_string()));
    }

    sqlx::query(
        r#"
        INSERT INTO store_requests (store_name, owner_name, phone, email, city, note, status)
        VALUES ($1, $2, $3, $4, '', 'Auto-provisioned 7-day free trial via Gmail OTP', 'approved')
        "#,
    )
    .bind(store_name)
    .bind(&admin.username)
    .bind(phone)
    .bind(&email)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    activity::log_action(
        &state.pool,
        Some(admin.admin_id),
        "store_trial_onboarding",
        "store",
        &store_id.to_string(),
        "ok",
        &format!("Self-serve 7-day trial store '{slug}' created by {email}"),
    )
    .await;

    Ok((
        StatusCode::CREATED,
        Json(StoreOnboardingResponse {
            id: store_id,
            slug,
            name_fa: store_name.to_string(),
            subscription_expires_at: expires_at,
        }),
    ))
}
