use std::net::SocketAddr;

use askama::Template;
use axum::extract::{ConnectInfo, Path, Query, State};
use axum::http::HeaderMap;
use axum::response::{IntoResponse, Redirect, Response};
use axum_extra::extract::cookie::CookieJar;

use crate::error::{AppError, AppResult};
use crate::filters::GameFilterQuery;
use crate::handlers::{
    ensure_csrf_cookie, extract_client_ip, parse_lang, render_template, resolve_or_create_guest,
};
use crate::i18n::{t, Lang};
use crate::models::{AgeRating, Category, GameDetail, GameMode, GameSummary, Platform, WebsiteSettings};
use crate::services::{game, like, settings, taxonomy};
use crate::state::AppState;

pub struct PageCtx {
    pub lang: Lang,
    pub lang_code: &'static str,
    pub dir: &'static str,
    pub other_lang: &'static str,
    pub other_label: &'static str,
    pub switch_url: String,
    pub csrf_token: String,
    pub site_name: String,
    pub site_description: String,
    pub logo_path: String,
    pub favicon_path: String,
}

impl PageCtx {
    pub fn t(&self, key: &str) -> &'static str {
        t(self.lang, key)
    }
}

async fn build_page_ctx(
    state: &AppState,
    lang: Lang,
    current_subpath: &str,
    csrf_token: String,
) -> AppResult<PageCtx> {
    let ws: WebsiteSettings = settings::get_settings(&state.pool, &state.cache).await?;
    if ws.maintenance_mode {
        return Err(AppError::ServiceUnavailable(
            "The site is temporarily under maintenance".to_string(),
        ));
    }
    let lc = lang.code();
    let other = lang.other();
    Ok(PageCtx {
        lang,
        lang_code: lc,
        dir: lang.dir(),
        other_lang: other.code(),
        other_label: lang.other_label(),
        switch_url: format!("/{}{}", other.code(), current_subpath),
        csrf_token,
        site_name: ws.localized_site_name(lc).to_string(),
        site_description: ws.localized_site_description(lc).to_string(),
        logo_path: ws.logo_path,
        favicon_path: ws.favicon_path,
    })
}

#[derive(Template)]
#[template(path = "public/home.html")]
struct HomeTemplate {
    ctx: PageCtx,
    featured_games: Vec<GameSummary>,
    most_liked_games: Vec<GameSummary>,
    categories: Vec<Category>,
}

#[derive(Template)]
#[template(path = "public/games_list.html")]
struct GamesListTemplate {
    ctx: PageCtx,
    games: Vec<GameSummary>,
    total_count: i64,
    page: i64,
    total_pages: i64,
    query_without_page: String,
    q: String,
    selected_platforms: Vec<String>,
    selected_categories: Vec<String>,
    selected_age_rating: String,
    selected_modes: Vec<String>,
    selected_year: String,
    selected_featured: bool,
    selected_sort: String,
    platforms: Vec<Platform>,
    categories: Vec<Category>,
    age_ratings: Vec<AgeRating>,
    game_modes: Vec<GameMode>,
}

impl GamesListTemplate {
    pub fn has_platform(&self, code: &str) -> bool {
        self.selected_platforms.iter().any(|p| p == code)
    }
    pub fn has_category(&self, slug: &str) -> bool {
        self.selected_categories.iter().any(|c| c == slug)
    }
    pub fn has_mode(&self, code: &str) -> bool {
        self.selected_modes.iter().any(|m| m == code)
    }
    pub fn prev_page_url(&self) -> String {
        self.page_url(self.page - 1)
    }
    pub fn next_page_url(&self) -> String {
        self.page_url(self.page + 1)
    }
    fn page_url(&self, target_page: i64) -> String {
        if self.query_without_page.is_empty() {
            format!("/{}/games?page={target_page}", self.ctx.lang_code)
        } else {
            format!(
                "/{}/games?{}&page={target_page}",
                self.ctx.lang_code, self.query_without_page
            )
        }
    }
}

#[derive(Template)]
#[template(path = "public/game_detail.html")]
struct GameDetailTemplate {
    ctx: PageCtx,
    game: GameDetail,
    related_games: Vec<GameSummary>,
}

#[derive(Template)]
#[template(path = "public/categories.html")]
struct CategoriesTemplate {
    ctx: PageCtx,
    categories: Vec<Category>,
}

#[derive(Template)]
#[template(path = "public/favorites.html")]
struct FavoritesTemplate {
    ctx: PageCtx,
    games: Vec<GameSummary>,
}

pub async fn root_redirect(State(state): State<AppState>) -> AppResult<Redirect> {
    let ws = settings::get_settings(&state.pool, &state.cache).await?;
    let default_lang = if ws.default_language == "en" { "en" } else { "fa" };
    Ok(Redirect::temporary(&format!("/{default_lang}/")))
}

pub async fn home_page(
    State(state): State<AppState>,
    Path(lang_str): Path<String>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let lang = parse_lang(&lang_str)?;
    let (jar, csrf) = ensure_csrf_cookie(jar, state.config.cookie_secure);
    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;

    let ws = settings::get_settings(&state.pool, &state.cache).await?;
    let featured_games =
        game::get_featured_games(&state.pool, lang.code(), guest_sid, ws.featured_limit).await?;
    let most_liked_games =
        game::get_most_liked_games(&state.pool, lang.code(), guest_sid, 6).await?;
    let categories = taxonomy::list_categories(&state.pool, &state.cache, true).await?;

    let ctx = build_page_ctx(&state, lang, "/", csrf).await?;
    let resp = render_template(HomeTemplate {
        ctx,
        featured_games,
        most_liked_games,
        categories,
    })?;
    Ok((jar, resp).into_response())
}

pub async fn games_catalog_page(
    State(state): State<AppState>,
    Path(lang_str): Path<String>,
    Query(pairs): Query<Vec<(String, String)>>,
    peer: Option<ConnectInfo<SocketAddr>>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let lang = parse_lang(&lang_str)?;
    let ip = extract_client_ip(peer, &headers, state.config.trust_proxy_headers);
    state
        .rate_limiter
        .check_and_increment(&format!("search:{ip}"), 120, std::time::Duration::from_secs(60))
        .await?;

    let (jar, csrf) = ensure_csrf_cookie(jar, state.config.cookie_secure);
    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;

    let ws = settings::get_settings(&state.pool, &state.cache).await?;
    let filter = GameFilterQuery::from_raw_pairs(&pairs, ws.games_per_page);
    let (games, total_count) =
        game::filter_published_games(&state.pool, &filter, lang.code(), guest_sid).await?;

    let total_pages = ((total_count + filter.per_page - 1) / filter.per_page).max(1);
    let query_without_page = filter.to_query_string_without_page();
    let subpath = if query_without_page.is_empty() {
        "/games".to_string()
    } else {
        format!("/games?{}&page={}", query_without_page, filter.page)
    };

    let platforms = taxonomy::list_platforms(&state.pool, &state.cache, true).await?;
    let categories = taxonomy::list_categories(&state.pool, &state.cache, true).await?;
    let age_ratings = taxonomy::list_age_ratings(&state.pool, &state.cache, true).await?;
    let game_modes = taxonomy::list_game_modes(&state.pool, &state.cache, true).await?;

    let ctx = build_page_ctx(&state, lang, &subpath, csrf).await?;
    let resp = render_template(GamesListTemplate {
        ctx,
        games,
        total_count,
        page: filter.page,
        total_pages,
        query_without_page,
        q: filter.q.unwrap_or_default(),
        selected_platforms: filter.platforms,
        selected_categories: filter.categories,
        selected_age_rating: filter.age_rating.unwrap_or_default(),
        selected_modes: filter.modes,
        selected_year: filter.year.map(|y| y.to_string()).unwrap_or_default(),
        selected_featured: filter.featured == Some(true),
        selected_sort: filter.sort.as_str().to_string(),
        platforms,
        categories,
        age_ratings,
        game_modes,
    })?;
    Ok((jar, resp).into_response())
}

pub async fn game_detail_page(
    State(state): State<AppState>,
    Path((lang_str, slug)): Path<(String, String)>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let lang = parse_lang(&lang_str)?;
    let (jar, csrf) = ensure_csrf_cookie(jar, state.config.cookie_secure);
    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;

    let detail =
        game::get_published_game_by_slug(&state.pool, &slug, lang.code(), guest_sid).await?;
    let related =
        game::get_related_games(&state.pool, detail.summary.id, lang.code(), guest_sid, 4).await?;

    let ctx = build_page_ctx(&state, lang, &format!("/games/{slug}"), csrf).await?;
    let resp = render_template(GameDetailTemplate {
        ctx,
        game: detail,
        related_games: related,
    })?;
    Ok((jar, resp).into_response())
}

pub async fn categories_page(
    State(state): State<AppState>,
    Path(lang_str): Path<String>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let lang = parse_lang(&lang_str)?;
    let (jar, csrf) = ensure_csrf_cookie(jar, state.config.cookie_secure);
    let (jar, _) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;
    let categories = taxonomy::list_categories(&state.pool, &state.cache, true).await?;

    let ctx = build_page_ctx(&state, lang, "/categories", csrf).await?;
    let resp = render_template(CategoriesTemplate { ctx, categories })?;
    Ok((jar, resp).into_response())
}

pub async fn favorites_page(
    State(state): State<AppState>,
    Path(lang_str): Path<String>,
    jar: CookieJar,
    headers: HeaderMap,
) -> AppResult<Response> {
    let lang = parse_lang(&lang_str)?;
    let (jar, csrf) = ensure_csrf_cookie(jar, state.config.cookie_secure);
    let (jar, guest_sid) = resolve_or_create_guest(&state, jar, &headers, false, false).await?;

    let games = match guest_sid {
        Some(sid) => like::list_favorites(&state.pool, sid, lang.code()).await?,
        None => Vec::new(),
    };

    let ctx = build_page_ctx(&state, lang, "/favorites", csrf).await?;
    let resp = render_template(FavoritesTemplate { ctx, games })?;
    Ok((jar, resp).into_response())
}
