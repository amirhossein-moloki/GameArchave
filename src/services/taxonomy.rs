use sqlx::{Row, SqlitePool};

use crate::auth::{now_sqlite, AuthAdmin};
use crate::cache::TtlCache;
use crate::error::{AppError, AppResult};
use crate::models::{AgeRating, Category, GameMode, Platform};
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

pub async fn list_platforms(pool: &SqlitePool, cache: &TtlCache, only_active: bool) -> AppResult<Vec<Platform>> {
    if only_active {
        if let Some(cached) = cache.get::<Vec<Platform>>(CACHE_PLATFORMS_ACTIVE).await {
            return Ok((*cached).clone());
        }
    }

    let sql = if only_active {
        "SELECT id, code, name, is_active, display_order FROM platforms WHERE is_active = 1 ORDER BY display_order ASC, id ASC"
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
            is_active: r.get::<i64, _>("is_active") == 1,
            display_order: r.get("display_order"),
        })
        .collect();

    if only_active {
        cache.set(CACHE_PLATFORMS_ACTIVE, items.clone()).await;
    }
    Ok(items)
}

pub async fn create_platform(
    pool: &SqlitePool,
    cache: &TtlCache,
    actor: &AuthAdmin,
    code: &str,
    name: &str,
    display_order: i64,
) -> AppResult<i64> {
    if !actor.is_super_admin() {
        return Err(AppError::Forbidden);
    }
    let code = validate_slug(code)?;
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Platform name is required".to_string()));
    }
    let now = now_sqlite();
    let res = sqlx::query(
        "INSERT INTO platforms (code, name, is_active, display_order, created_at, updated_at) VALUES (?, ?, 1, ?, ?, ?)",
    )
    .bind(&code)
    .bind(name)
    .bind(display_order)
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Platform code already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    let id = res.last_insert_rowid();
    cache.invalidate_prefix("tax:platforms").await;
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
    pool: &SqlitePool,
    cache: &TtlCache,
    actor: &AuthAdmin,
    id: i64,
    name: &str,
    is_active: bool,
    display_order: i64,
) -> AppResult<()> {
    if !actor.is_super_admin() {
        return Err(AppError::Forbidden);
    }
    let name = name.trim();
    if name.is_empty() {
        return Err(AppError::Validation("Platform name is required".to_string()));
    }
    let now = now_sqlite();
    let res = sqlx::query(
        "UPDATE platforms SET name = ?, is_active = ?, display_order = ?, updated_at = ? WHERE id = ?",
    )
    .bind(name)
    .bind(if is_active { 1 } else { 0 })
    .bind(display_order)
    .bind(&now)
    .bind(id)
    .execute(pool)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    cache.invalidate_prefix("tax:platforms").await;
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

pub async fn list_categories(pool: &SqlitePool, cache: &TtlCache, only_active: bool) -> AppResult<Vec<Category>> {
    if only_active {
        if let Some(cached) = cache.get::<Vec<Category>>(CACHE_CATEGORIES_ACTIVE).await {
            return Ok((*cached).clone());
        }
    }

    let where_clause = if only_active { "WHERE c.is_active = 1" } else { "" };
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
            is_active: r.get::<i64, _>("is_active") == 1,
            display_order: r.get("display_order"),
            name_fa: r.get("name_fa"),
            description_fa: r.get("description_fa"),
            name_en: r.get("name_en"),
            description_en: r.get("description_en"),
        })
        .collect();

    if only_active {
        cache.set(CACHE_CATEGORIES_ACTIVE, items.clone()).await;
    }
    Ok(items)
}

#[allow(clippy::too_many_arguments)]
pub async fn create_category(
    pool: &SqlitePool,
    cache: &TtlCache,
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
    let slug = validate_slug(slug)?;
    let (name_fa, name_en) = (name_fa.trim(), name_en.trim());
    if name_fa.is_empty() || name_en.is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English category names are required".to_string(),
        ));
    }
    let now = now_sqlite();
    let mut tx = pool.begin().await?;

    let res = sqlx::query(
        "INSERT INTO categories (slug, image_path, is_active, display_order, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .bind(&slug)
    .bind(&image_path)
    .bind(if is_active { 1 } else { 0 })
    .bind(display_order)
    .bind(&now)
    .bind(&now)
    .execute(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Category slug already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    let id = res.last_insert_rowid();
    for (lang, name, desc) in [
        ("fa", name_fa, description_fa.trim()),
        ("en", name_en, description_en.trim()),
    ] {
        sqlx::query(
            "INSERT INTO category_translations (category_id, language_code, name, description) VALUES (?, ?, ?, ?)",
        )
        .bind(id)
        .bind(lang)
        .bind(name)
        .bind(desc)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    cache.invalidate_prefix("tax:categories").await;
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
    pool: &SqlitePool,
    cache: &TtlCache,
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
    let slug = validate_slug(slug)?;
    let (name_fa, name_en) = (name_fa.trim(), name_en.trim());
    if name_fa.is_empty() || name_en.is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English category names are required".to_string(),
        ));
    }
    let now = now_sqlite();
    let mut tx = pool.begin().await?;

    let res = sqlx::query(
        "UPDATE categories SET slug = ?, image_path = COALESCE(?, image_path), is_active = ?, display_order = ?, updated_at = ? WHERE id = ?",
    )
    .bind(&slug)
    .bind(&image_path)
    .bind(if is_active { 1 } else { 0 })
    .bind(display_order)
    .bind(&now)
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
            VALUES (?, ?, ?, ?)
            ON CONFLICT(category_id, language_code) DO UPDATE SET name = excluded.name, description = excluded.description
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

    cache.invalidate_prefix("tax:categories").await;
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

pub async fn list_age_ratings(pool: &SqlitePool, cache: &TtlCache, only_active: bool) -> AppResult<Vec<AgeRating>> {
    if only_active {
        if let Some(cached) = cache.get::<Vec<AgeRating>>(CACHE_AGE_RATINGS_ACTIVE).await {
            return Ok((*cached).clone());
        }
    }

    let sql = if only_active {
        "SELECT id, code, label, minimum_age, is_active, display_order FROM age_ratings WHERE is_active = 1 ORDER BY display_order ASC, id ASC"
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
            minimum_age: r.get("minimum_age"),
            is_active: r.get::<i64, _>("is_active") == 1,
            display_order: r.get("display_order"),
        })
        .collect();

    if only_active {
        cache.set(CACHE_AGE_RATINGS_ACTIVE, items.clone()).await;
    }
    Ok(items)
}

pub async fn create_age_rating(
    pool: &SqlitePool,
    cache: &TtlCache,
    actor: &AuthAdmin,
    code: &str,
    label: &str,
    minimum_age: Option<i64>,
    display_order: i64,
) -> AppResult<i64> {
    let code = validate_slug(code)?;
    let label = label.trim();
    if label.is_empty() {
        return Err(AppError::Validation("Age rating label is required".to_string()));
    }
    let res = sqlx::query(
        "INSERT INTO age_ratings (code, label, minimum_age, is_active, display_order) VALUES (?, ?, ?, 1, ?)",
    )
    .bind(&code)
    .bind(label)
    .bind(minimum_age)
    .bind(display_order)
    .execute(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Age rating code already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    let id = res.last_insert_rowid();
    cache.invalidate_prefix("tax:age_ratings").await;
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
    pool: &SqlitePool,
    cache: &TtlCache,
    actor: &AuthAdmin,
    id: i64,
    label: &str,
    minimum_age: Option<i64>,
    is_active: bool,
    display_order: i64,
) -> AppResult<()> {
    let label = label.trim();
    if label.is_empty() {
        return Err(AppError::Validation("Age rating label is required".to_string()));
    }
    let res = sqlx::query(
        "UPDATE age_ratings SET label = ?, minimum_age = ?, is_active = ?, display_order = ? WHERE id = ?",
    )
    .bind(label)
    .bind(minimum_age)
    .bind(if is_active { 1 } else { 0 })
    .bind(display_order)
    .bind(id)
    .execute(pool)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    cache.invalidate_prefix("tax:age_ratings").await;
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

pub async fn list_game_modes(pool: &SqlitePool, cache: &TtlCache, only_active: bool) -> AppResult<Vec<GameMode>> {
    if only_active {
        if let Some(cached) = cache.get::<Vec<GameMode>>(CACHE_GAME_MODES_ACTIVE).await {
            return Ok((*cached).clone());
        }
    }

    let where_clause = if only_active { "WHERE gm.is_active = 1" } else { "" };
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
            is_active: r.get::<i64, _>("is_active") == 1,
            display_order: r.get("display_order"),
            name_fa: r.get("name_fa"),
            name_en: r.get("name_en"),
        })
        .collect();

    if only_active {
        cache.set(CACHE_GAME_MODES_ACTIVE, items.clone()).await;
    }
    Ok(items)
}

pub async fn create_game_mode(
    pool: &SqlitePool,
    cache: &TtlCache,
    actor: &AuthAdmin,
    code: &str,
    name_fa: &str,
    name_en: &str,
    display_order: i64,
) -> AppResult<i64> {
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
    let res = sqlx::query(
        "INSERT INTO game_modes (code, is_active, display_order) VALUES (?, 1, ?)",
    )
    .bind(&code)
    .bind(display_order)
    .execute(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Game mode code already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    let id = res.last_insert_rowid();
    for (lang, name) in [("fa", name_fa), ("en", name_en)] {
        sqlx::query(
            "INSERT INTO game_mode_translations (game_mode_id, language_code, name) VALUES (?, ?, ?)",
        )
        .bind(id)
        .bind(lang)
        .bind(name)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    cache.invalidate_prefix("tax:game_modes").await;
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
    pool: &SqlitePool,
    cache: &TtlCache,
    actor: &AuthAdmin,
    id: i64,
    name_fa: &str,
    name_en: &str,
    is_active: bool,
    display_order: i64,
) -> AppResult<()> {
    let (name_fa, name_en) = (name_fa.trim(), name_en.trim());
    if name_fa.is_empty() || name_en.is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English game mode names are required".to_string(),
        ));
    }

    let mut tx = pool.begin().await?;
    let res = sqlx::query(
        "UPDATE game_modes SET is_active = ?, display_order = ? WHERE id = ?",
    )
    .bind(if is_active { 1 } else { 0 })
    .bind(display_order)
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
            VALUES (?, ?, ?)
            ON CONFLICT(game_mode_id, language_code) DO UPDATE SET name = excluded.name
            "#,
        )
        .bind(id)
        .bind(lang)
        .bind(name)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    cache.invalidate_prefix("tax:game_modes").await;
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
