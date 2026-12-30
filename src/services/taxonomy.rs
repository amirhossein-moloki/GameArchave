use sqlx::{PgPool, Row};

use crate::auth::AuthAdmin;
use crate::cache::RedisService;
use crate::error::{AppError, AppResult};
use crate::models::{AgeRating, Category, Company, GameMode, Platform};
use crate::services::activity;

const CACHE_PLATFORMS_ACTIVE: &str = "tax:platforms:active";
const CACHE_CATEGORIES_ACTIVE: &str = "tax:categories:active";
const CACHE_AGE_RATINGS_ACTIVE: &str = "tax:age_ratings:active";
const CACHE_GAME_MODES_ACTIVE: &str = "tax:game_modes:active";

/// Generates a clean, URL-safe ASCII slug from an English title (transliterating common accents).
pub fn slugify_from_title(title: &str) -> String {
    let mut out = String::with_capacity(title.len());
    let mut prev_dash = true;
    for ch in title.trim().chars() {
        if matches!(ch, '\'' | '\u{2019}' | '\u{2122}' | '\u{00AE}') {
            continue;
        }
        let mapped = match ch.to_ascii_lowercase() {
            'a'..='z' | '0'..='9' => Some(ch.to_ascii_lowercase()),
            'á' | 'à' | 'â' | 'ä' | 'ã' | 'å' | 'Á' | 'À' | 'Â' | 'Ä' | 'Ã' | 'Å' => Some('a'),
            'é' | 'è' | 'ê' | 'ë' | 'É' | 'È' | 'Ê' | 'Ë' => Some('e'),
            'í' | 'ì' | 'î' | 'ï' | 'Í' | 'Ì' | 'Î' | 'Ï' => Some('i'),
            'ó' | 'ò' | 'ô' | 'ö' | 'õ' | 'ø' | 'Ó' | 'Ò' | 'Ô' | 'Ö' | 'Õ' | 'Ø' => Some('o'),
            'ú' | 'ù' | 'û' | 'ü' | 'Ú' | 'Ù' | 'Û' | 'Ü' => Some('u'),
            'ñ' | 'Ñ' => Some('n'),
            'ç' | 'Ç' => Some('c'),
            _ => None,
        };
        if let Some(c) = mapped {
            out.push(c);
            prev_dash = false;
        } else if !prev_dash {
            out.push('-');
            prev_dash = true;
        }
    }
    let trimmed = out.trim_end_matches('-');
    if trimmed.len() <= 100 {
        trimmed.to_string()
    } else {
        trimmed[..100].trim_end_matches('-').to_string()
    }
}

pub fn validate_slug(slug: &str) -> AppResult<String> {
    let s = slug.trim().to_ascii_lowercase();
    if s.is_empty()
        || s.len() > 100
        || !s
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-')
        || s.starts_with('-')
        || s.ends_with('-')
    {
        return Err(AppError::Validation(
            "Slug must be lowercase alphanumeric with hyphens (e.g. 'action-rpg')".to_string(),
        ));
    }
    Ok(s)
}

// --- Platforms ---

pub async fn list_platforms(
    pool: &PgPool,
    redis: &RedisService,
    only_active: bool,
) -> AppResult<Vec<Platform>> {
    if only_active {
        if let Some(cached) = redis.get_json::<Vec<Platform>>(CACHE_PLATFORMS_ACTIVE).await {
            return Ok(cached);
        }
    }

    let sql = if only_active {
        "SELECT id, code, name, is_active, display_order FROM platforms WHERE is_active = TRUE ORDER BY display_order ASC, id ASC"
    } else {
        "SELECT id, code, name, is_active, display_order FROM platforms ORDER BY display_order ASC, id ASC"
    };
    let rows = sqlx::query(sql).fetch_all(pool).await?;
    let items: Vec<Platform> = rows
        .into_iter()
        .map(|r| Platform {
            id: r.get("id"),
            code: r.get("code"),
            name: r.get("name"),
            is_active: r.get("is_active"),
            display_order: r.get::<i32, _>("display_order") as i64,
        })
        .collect();

    if only_active {
        redis.set_json(CACHE_PLATFORMS_ACTIVE, &items).await;
    }
    Ok(items)
}

pub async fn create_platform(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    code: &str,
    name: &str,
    display_order: i64,
) -> AppResult<i64> {
    actor.require_super_admin()?;
    let code = validate_slug(code)?;
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Platform name is required".to_string()));
    }
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO platforms (code, name, is_active, display_order, created_at, updated_at) VALUES ($1, $2, TRUE, $3, NOW(), NOW()) RETURNING id",
    )
    .bind(&code)
    .bind(name)
    .bind(display_order as i32)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Platform code already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    redis.invalidate_prefix("tax:platforms").await;
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_platform",
        "platform",
        &id.to_string(),
        "success",
        &format!("Created platform '{code}'"),
    )
    .await;
    Ok(id)
}

pub async fn update_platform(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    id: i64,
    name: &str,
    is_active: bool,
    display_order: i64,
) -> AppResult<()> {
    actor.require_super_admin()?;
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Platform name is required".to_string()));
    }
    let res = sqlx::query(
        "UPDATE platforms SET name = $1, is_active = $2, display_order = $3, updated_at = NOW() WHERE id = $4",
    )
    .bind(name)
    .bind(is_active)
    .bind(display_order as i32)
    .bind(id)
    .execute(pool)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    redis.invalidate_prefix("tax:platforms").await;
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_platform",
        "platform",
        &id.to_string(),
        "success",
        &format!("Updated platform active={is_active}"),
    )
    .await;
    Ok(())
}

// --- Categories ---

pub async fn list_categories(
    pool: &PgPool,
    redis: &RedisService,
    only_active: bool,
) -> AppResult<Vec<Category>> {
    if only_active {
        if let Some(cached) = redis.get_json::<Vec<Category>>(CACHE_CATEGORIES_ACTIVE).await {
            return Ok(cached);
        }
    }

    let where_clause = if only_active { "WHERE c.is_active = TRUE" } else { "" };
    let sql = format!(
        r#"
        SELECT c.id, c.slug, c.image_path, c.is_active, c.display_order,
               COALESCE(t_fa.name, '') AS name_fa,
               COALESCE(t_fa.description, '') AS description_fa,
               COALESCE(t_en.name, '') AS name_en,
               COALESCE(t_en.description, '') AS description_en
        FROM categories c
        LEFT JOIN category_translations t_fa ON t_fa.category_id = c.id AND t_fa.language_code = 'fa'
        LEFT JOIN category_translations t_en ON t_en.category_id = c.id AND t_en.language_code = 'en'
        {where_clause}
        ORDER BY c.display_order ASC, c.id ASC
        "#
    );

    let rows = sqlx::query(&sql).fetch_all(pool).await?;
    let items: Vec<Category> = rows
        .into_iter()
        .map(|r| Category {
            id: r.get("id"),
            slug: r.get("slug"),
            image_path: r.get("image_path"),
            is_active: r.get("is_active"),
            display_order: r.get::<i32, _>("display_order") as i64,
            name_fa: r.get("name_fa"),
            description_fa: r.get("description_fa"),
            name_en: r.get("name_en"),
            description_en: r.get("description_en"),
        })
        .collect();

    if only_active {
        redis.set_json(CACHE_CATEGORIES_ACTIVE, &items).await;
    }
    Ok(items)
}

#[allow(clippy::too_many_arguments)]
pub async fn create_category(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    slug: &str,
    name_fa: &str,
    description_fa: &str,
    name_en: &str,
    description_en: &str,
    image_path: Option<String>,
    display_order: i64,
    is_active: bool,
) -> AppResult<i64> {
    actor.require_platform_admin()?;
    let slug = validate_slug(slug)?;
    let (name_fa, name_en) = (name_fa.trim(), name_en.trim());
    if name_fa.is_empty() || name_en.is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English category names are required".to_string(),
        ));
    }
    let mut tx = pool.begin().await?;

    let id: i64 = sqlx::query_scalar(
        "INSERT INTO categories (slug, image_path, is_active, display_order, created_at, updated_at) VALUES ($1, $2, $3, $4, NOW(), NOW()) RETURNING id",
    )
    .bind(&slug)
    .bind(&image_path)
    .bind(is_active)
    .bind(display_order as i32)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Category slug already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    for (lang, name, desc) in [
        ("fa", name_fa, description_fa.trim()),
        ("en", name_en, description_en.trim()),
    ] {
        sqlx::query(
            "INSERT INTO category_translations (category_id, language_code, name, description) VALUES ($1, $2, $3, $4)",
        )
        .bind(id)
        .bind(lang)
        .bind(name)
        .bind(desc)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    redis.invalidate_prefix("tax:categories").await;
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_category",
        "category",
        &id.to_string(),
        "success",
        &format!("Created category '{slug}'"),
    )
    .await;
    Ok(id)
}

#[allow(clippy::too_many_arguments)]
pub async fn update_category(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    id: i64,
    slug: &str,
    name_fa: &str,
    description_fa: &str,
    name_en: &str,
    description_en: &str,
    image_path: Option<String>,
    display_order: i64,
    is_active: bool,
) -> AppResult<()> {
    actor.require_platform_admin()?;
    let slug = validate_slug(slug)?;
    let (name_fa, name_en) = (name_fa.trim(), name_en.trim());
    if name_fa.is_empty() || name_en.is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English category names are required".to_string(),
        ));
    }
    let mut tx = pool.begin().await?;

    let res = sqlx::query(
        "UPDATE categories SET slug = $1, image_path = COALESCE($2, image_path), is_active = $3, display_order = $4, updated_at = NOW() WHERE id = $5",
    )
    .bind(&slug)
    .bind(&image_path)
    .bind(is_active)
    .bind(display_order as i32)
    .bind(id)
    .execute(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Category slug already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    for (lang, name, desc) in [
        ("fa", name_fa, description_fa.trim()),
        ("en", name_en, description_en.trim()),
    ] {
        sqlx::query(
            r#"
            INSERT INTO category_translations (category_id, language_code, name, description)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT(category_id, language_code) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description
            "#,
        )
        .bind(id)
        .bind(lang)
        .bind(name)
        .bind(desc)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    redis.invalidate_prefix("tax:categories").await;
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_category",
        "category",
        &id.to_string(),
        "success",
        &format!("Updated category '{slug}' active={is_active}"),
    )
    .await;
    Ok(())
}

// --- Age Ratings ---

pub async fn list_age_ratings(
    pool: &PgPool,
    redis: &RedisService,
    only_active: bool,
) -> AppResult<Vec<AgeRating>> {
    if only_active {
        if let Some(cached) = redis.get_json::<Vec<AgeRating>>(CACHE_AGE_RATINGS_ACTIVE).await {
            return Ok(cached);
        }
    }

    let sql = if only_active {
        "SELECT id, code, label, minimum_age, is_active, display_order FROM age_ratings WHERE is_active = TRUE ORDER BY display_order ASC, id ASC"
    } else {
        "SELECT id, code, label, minimum_age, is_active, display_order FROM age_ratings ORDER BY display_order ASC, id ASC"
    };
    let rows = sqlx::query(sql).fetch_all(pool).await?;
    let items: Vec<AgeRating> = rows
        .into_iter()
        .map(|r| AgeRating {
            id: r.get("id"),
            code: r.get("code"),
            label: r.get("label"),
            minimum_age: r.get::<Option<i32>, _>("minimum_age").map(|v| v as i64),
            is_active: r.get("is_active"),
            display_order: r.get::<i32, _>("display_order") as i64,
        })
        .collect();

    if only_active {
        redis.set_json(CACHE_AGE_RATINGS_ACTIVE, &items).await;
    }
    Ok(items)
}

pub async fn create_age_rating(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    code: &str,
    label: &str,
    minimum_age: Option<i64>,
    display_order: i64,
) -> AppResult<i64> {
    actor.require_platform_admin()?;
    let code = validate_slug(code)?;
    let label = label.trim();
    if label.is_empty() {
        return Err(AppError::Validation("Age rating label is required".to_string()));
    }
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO age_ratings (code, label, minimum_age, is_active, display_order) VALUES ($1, $2, $3, TRUE, $4) RETURNING id",
    )
    .bind(&code)
    .bind(label)
    .bind(minimum_age.map(|v| v as i32))
    .bind(display_order as i32)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Age rating code already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    redis.invalidate_prefix("tax:age_ratings").await;
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_age_rating",
        "age_rating",
        &id.to_string(),
        "success",
        &format!("Created age rating '{label}'"),
    )
    .await;
    Ok(id)
}

pub async fn update_age_rating(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    id: i64,
    label: &str,
    minimum_age: Option<i64>,
    is_active: bool,
    display_order: i64,
) -> AppResult<()> {
    actor.require_platform_admin()?;
    let label = label.trim();
    if label.is_empty() {
        return Err(AppError::Validation("Age rating label is required".to_string()));
    }
    let res = sqlx::query(
        "UPDATE age_ratings SET label = $1, minimum_age = $2, is_active = $3, display_order = $4 WHERE id = $5",
    )
    .bind(label)
    .bind(minimum_age.map(|v| v as i32))
    .bind(is_active)
    .bind(display_order as i32)
    .bind(id)
    .execute(pool)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    redis.invalidate_prefix("tax:age_ratings").await;
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_age_rating",
        "age_rating",
        &id.to_string(),
        "success",
        &format!("Updated age rating '{label}' active={is_active}"),
    )
    .await;
    Ok(())
}

// --- Game Modes ---

pub async fn list_game_modes(
    pool: &PgPool,
    redis: &RedisService,
    only_active: bool,
) -> AppResult<Vec<GameMode>> {
    if only_active {
        if let Some(cached) = redis.get_json::<Vec<GameMode>>(CACHE_GAME_MODES_ACTIVE).await {
            return Ok(cached);
        }
    }

    let where_clause = if only_active { "WHERE gm.is_active = TRUE" } else { "" };
    let sql = format!(
        r#"
        SELECT gm.id, gm.code, gm.is_active, gm.display_order,
               COALESCE(t_fa.name, '') AS name_fa,
               COALESCE(t_en.name, '') AS name_en
        FROM game_modes gm
        LEFT JOIN game_mode_translations t_fa ON t_fa.game_mode_id = gm.id AND t_fa.language_code = 'fa'
        LEFT JOIN game_mode_translations t_en ON t_en.game_mode_id = gm.id AND t_en.language_code = 'en'
        {where_clause}
        ORDER BY gm.display_order ASC, gm.id ASC
        "#
    );

    let rows = sqlx::query(&sql).fetch_all(pool).await?;
    let items: Vec<GameMode> = rows
        .into_iter()
        .map(|r| GameMode {
            id: r.get("id"),
            code: r.get("code"),
            is_active: r.get("is_active"),
            display_order: r.get::<i32, _>("display_order") as i64,
            name_fa: r.get("name_fa"),
            name_en: r.get("name_en"),
        })
        .collect();

    if only_active {
        redis.set_json(CACHE_GAME_MODES_ACTIVE, &items).await;
    }
    Ok(items)
}

pub async fn create_game_mode(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    code: &str,
    name_fa: &str,
    name_en: &str,
    display_order: i64,
) -> AppResult<i64> {
    actor.require_platform_admin()?;
    let code = code.trim().to_ascii_lowercase().replace('-', "_");
    if code.is_empty() || !code.chars().all(|c| c.is_ascii_alphanumeric() || c == '_') {
        return Err(AppError::Validation("Invalid game mode code".to_string()));
    }
    let (name_fa, name_en) = (name_fa.trim(), name_en.trim());
    if name_fa.is_empty() || name_en.is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English game mode names are required".to_string(),
        ));
    }

    let mut tx = pool.begin().await?;
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO game_modes (code, is_active, display_order) VALUES ($1, TRUE, $2) RETURNING id",
    )
    .bind(&code)
    .bind(display_order as i32)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Game mode code already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    for (lang, name) in [("fa", name_fa), ("en", name_en)] {
        sqlx::query(
            "INSERT INTO game_mode_translations (game_mode_id, language_code, name) VALUES ($1, $2, $3)",
        )
        .bind(id)
        .bind(lang)
        .bind(name)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    redis.invalidate_prefix("tax:game_modes").await;
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_game_mode",
        "game_mode",
        &id.to_string(),
        "success",
        &format!("Created game mode '{code}'"),
    )
    .await;
    Ok(id)
}

pub async fn update_game_mode(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    id: i64,
    name_fa: &str,
    name_en: &str,
    is_active: bool,
    display_order: i64,
) -> AppResult<()> {
    actor.require_platform_admin()?;
    let (name_fa, name_en) = (name_fa.trim(), name_en.trim());
    if name_fa.is_empty() || name_en.is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English game mode names are required".to_string(),
        ));
    }

    let mut tx = pool.begin().await?;
    let res = sqlx::query(
        "UPDATE game_modes SET is_active = $1, display_order = $2 WHERE id = $3",
    )
    .bind(is_active)
    .bind(display_order as i32)
    .bind(id)
    .execute(&mut *tx)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    for (lang, name) in [("fa", name_fa), ("en", name_en)] {
        sqlx::query(
            r#"
            INSERT INTO game_mode_translations (game_mode_id, language_code, name)
            VALUES ($1, $2, $3)
            ON CONFLICT(game_mode_id, language_code) DO UPDATE SET name = EXCLUDED.name
            "#,
        )
        .bind(id)
        .bind(lang)
        .bind(name)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    redis.invalidate_prefix("tax:game_modes").await;
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_game_mode",
        "game_mode",
        &id.to_string(),
        "success",
        &format!("Updated game mode active={is_active}"),
    )
    .await;
    Ok(())
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct StoreCompanySummary {
    #[serde(flatten)]
    pub company: Company,
    pub game_count: i64,
    pub sample_cover_path: Option<String>,
}

pub async fn list_companies(pool: &PgPool, active_only: bool) -> AppResult<Vec<Company>> {
    let sql = if active_only {
        "SELECT id, slug, name_fa, name_en, description_fa, description_en, banner_path, logo_path, is_active, display_order FROM companies WHERE is_active = TRUE ORDER BY display_order ASC, id ASC"
    } else {
        "SELECT id, slug, name_fa, name_en, description_fa, description_en, banner_path, logo_path, is_active, display_order FROM companies ORDER BY display_order ASC, id ASC"
    };
    let rows = sqlx::query(sql).fetch_all(pool).await?;
    Ok(rows
        .into_iter()
        .map(|r| Company {
            id: r.get("id"),
            slug: r.get("slug"),
            name_fa: r.get("name_fa"),
            name_en: r.get("name_en"),
            description_fa: r.get("description_fa"),
            description_en: r.get("description_en"),
            banner_path: r.get("banner_path"),
            logo_path: r.get("logo_path"),
            is_active: r.get("is_active"),
            display_order: r.get("display_order"),
        })
        .collect())
}

pub async fn list_store_companies(pool: &PgPool, store_id: i64) -> AppResult<Vec<StoreCompanySummary>> {
    let rows = sqlx::query(
        r#"
        SELECT c.id, c.slug, c.name_fa, c.name_en, c.description_fa, c.description_en,
               c.banner_path, c.logo_path, c.is_active, c.display_order,
               COUNT(g.id) AS game_count,
               MAX(COALESCE(g.ps5_cover_path, g.ps4_cover_path)) AS sample_cover_path
        FROM companies c
        JOIN games g ON g.company_id = c.id AND g.status = 'published'
        JOIN store_games sg ON sg.game_id = g.id AND sg.store_id = $1 AND sg.is_available = TRUE
        WHERE c.is_active = TRUE
        GROUP BY c.id
        ORDER BY game_count DESC, c.display_order ASC, c.id ASC
        "#,
    )
    .bind(store_id)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| StoreCompanySummary {
            company: Company {
                id: r.get("id"),
                slug: r.get("slug"),
                name_fa: r.get("name_fa"),
                name_en: r.get("name_en"),
                description_fa: r.get("description_fa"),
                description_en: r.get("description_en"),
                banner_path: r.get("banner_path"),
                logo_path: r.get("logo_path"),
                is_active: r.get("is_active"),
                display_order: r.get("display_order"),
            },
            game_count: r.get("game_count"),
            sample_cover_path: r.get("sample_cover_path"),
        })
        .collect())
}

pub async fn get_active_company_by_slug(pool: &PgPool, slug: &str) -> AppResult<Company> {
    let r = sqlx::query(
        "SELECT id, slug, name_fa, name_en, description_fa, description_en, banner_path, logo_path, is_active, display_order FROM companies WHERE slug = $1 AND is_active = TRUE",
    )
    .bind(slug.trim().to_ascii_lowercase())
    .fetch_optional(pool)
    .await?
    .ok_or(AppError::NotFound)?;

    Ok(Company {
        id: r.get("id"),
        slug: r.get("slug"),
        name_fa: r.get("name_fa"),
        name_en: r.get("name_en"),
        description_fa: r.get("description_fa"),
        description_en: r.get("description_en"),
        banner_path: r.get("banner_path"),
        logo_path: r.get("logo_path"),
        is_active: r.get("is_active"),
        display_order: r.get("display_order"),
    })
}

pub async fn create_company(
    pool: &PgPool,
    actor: &AuthAdmin,
    slug: &str,
    name_fa: &str,
    name_en: &str,
    description_fa: &str,
    description_en: &str,
    display_order: i32,
) -> AppResult<i64> {
    actor.require_platform_admin()?;
    let slug = validate_slug(slug)?;
    if name_fa.trim().is_empty() || name_en.trim().is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English company names are required".to_string(),
        ));
    }

    let id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO companies (slug, name_fa, name_en, description_fa, description_en, display_order)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
        "#,
    )
    .bind(&slug)
    .bind(name_fa.trim())
    .bind(name_en.trim())
    .bind(description_fa.trim())
    .bind(description_en.trim())
    .bind(display_order)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Company slug already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_company",
        "company",
        &id.to_string(),
        "success",
        &format!("Created company {slug}"),
    )
    .await;
    Ok(id)
}

#[allow(clippy::too_many_arguments)]
pub async fn update_company(
    pool: &PgPool,
    actor: &AuthAdmin,
    id: i64,
    slug: &str,
    name_fa: &str,
    name_en: &str,
    description_fa: &str,
    description_en: &str,
    is_active: bool,
    display_order: i32,
) -> AppResult<()> {
    actor.require_platform_admin()?;
    let slug = validate_slug(slug)?;
    if name_fa.trim().is_empty() || name_en.trim().is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English company names are required".to_string(),
        ));
    }

    let result = sqlx::query(
        r#"
        UPDATE companies
        SET slug = $1, name_fa = $2, name_en = $3,
            description_fa = $4, description_en = $5,
            is_active = $6, display_order = $7, updated_at = NOW()
        WHERE id = $8
        "#,
    )
    .bind(&slug)
    .bind(name_fa.trim())
    .bind(name_en.trim())
    .bind(description_fa.trim())
    .bind(description_en.trim())
    .bind(is_active)
    .bind(display_order)
    .bind(id)
    .execute(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Company slug already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_company",
        "company",
        &id.to_string(),
        "success",
        &format!("Updated company {slug}"),
    )
    .await;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::slugify_from_title;

    #[test]
    fn test_slugify_from_english_title() {
        assert_eq!(slugify_from_title("God of War Ragnarök"), "god-of-war-ragnarok");
        assert_eq!(slugify_from_title("Marvel's Spider-Man 2"), "marvels-spider-man-2");
        assert_eq!(slugify_from_title("  The Last of Us™: Part I  "), "the-last-of-us-part-i");
        assert_eq!(slugify_from_title("Ghost of Tsushima Director's Cut"), "ghost-of-tsushima-directors-cut");
    }
}
