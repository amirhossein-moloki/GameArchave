use std::collections::HashMap;
use std::path::Path;

use sqlx::{QueryBuilder, Row, Sqlite, SqlitePool};

use crate::auth::{now_sqlite, AuthAdmin};
use crate::error::{AppError, AppResult};
use crate::filters::{apply_published_filters, apply_sort_clause, GameFilterQuery};
use crate::media::{delete_stored_file, parse_external_video_url};
use crate::models::{AgeRating, Category, GameDetail, GameMode, GameStatus, GameSummary, MediaItem, Platform};
use crate::services::activity;
use crate::services::taxonomy::{slugify_from_title, validate_slug};

#[derive(Debug, Clone)]
pub struct GameWriteInput {
    pub slug: String,
    pub title_fa: String,
    pub description_fa: String,
    pub title_en: String,
    pub description_en: String,
    pub ps4_cover_path: Option<String>,
    pub ps5_cover_path: Option<String>,
    pub age_rating_id: Option<i64>,
    pub release_date: Option<String>,
    pub status: GameStatus,
    pub is_featured: bool,
    pub platform_ids: Vec<i64>,
    pub category_ids: Vec<i64>,
    pub game_mode_ids: Vec<i64>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct DashboardStats {
    pub total_games: i64,
    pub published_games: i64,
    pub draft_games: i64,
    pub archived_games: i64,
    pub total_likes: i64,
    pub active_categories: i64,
    pub top_liked: Vec<GameSummary>,
}

/// Fetches platforms for a batch of game IDs in one query to avoid N+1 overhead.
async fn fetch_platforms_map(
    pool: &SqlitePool,
    game_ids: &[i64],
) -> AppResult<HashMap<i64, Vec<Platform>>> {
    let mut map: HashMap<i64, Vec<Platform>> = HashMap::new();
    if game_ids.is_empty() {
        return Ok(map);
    }

    let mut qb: QueryBuilder<Sqlite> = QueryBuilder::new(
        r#"
        SELECT gp.game_id, p.id, p.code, p.name, p.is_active, p.display_order
        FROM game_platforms gp
        JOIN platforms p ON p.id = gp.platform_id
        WHERE gp.game_id IN (
        "#,
    );
    let mut sep = qb.separated(", ");
    for id in game_ids {
        sep.push_bind(*id);
    }
    qb.push(") ORDER BY p.display_order ASC, p.id ASC");

    let rows = qb.build().fetch_all(pool).await?;
    for r in rows {
        let gid: i64 = r.get("game_id");
        map.entry(gid).or_default().push(Platform {
            id: r.get("id"),
            code: r.get("code"),
            name: r.get("name"),
            is_active: r.get::<i64, _>("is_active") == 1,
            display_order: r.get("display_order"),
        });
    }
    Ok(map)
}

fn map_summary_row(
    r: &sqlx::sqlite::SqliteRow,
    platforms: Vec<Platform>,
) -> GameSummary {
    GameSummary {
        id: r.get("id"),
        slug: r.get("slug"),
        title: r.get("display_title"),
        description: r.get("display_description"),
        ps4_cover_path: r.get("ps4_cover_path"),
        ps5_cover_path: r.get("ps5_cover_path"),
        age_rating_label: r.get("age_rating_label"),
        age_rating_code: r.get("age_rating_code"),
        release_date: r.get("release_date"),
        status: r.get("status"),
        is_featured: r.get::<i64, _>("is_featured") == 1,
        like_count: r.get("like_count"),
        is_liked: r.get::<i64, _>("is_liked") == 1,
        platforms,
    }
}

pub async fn filter_published_games(
    pool: &SqlitePool,
    filter: &GameFilterQuery,
    lang: &str,
    guest_session_id: Option<i64>,
) -> AppResult<(Vec<GameSummary>, i64)> {
    let mut qb: QueryBuilder<Sqlite> = QueryBuilder::new(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.release_date, g.status, g.is_featured,
               COALESCE(NULLIF(gt_req.title, ''), gt_fa.title, g.slug) AS display_title,
               COALESCE(NULLIF(gt_req.description, ''), gt_fa.description, '') AS display_description,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id) AS like_count,
               CASE WHEN EXISTS (
                   SELECT 1 FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.guest_session_id = 
        "#,
    );
    qb.push_bind(guest_session_id.unwrap_or(-1));
    qb.push(
        r#"
               ) THEN 1 ELSE 0 END AS is_liked,
               COUNT(*) OVER() AS total_count
        FROM games g
        LEFT JOIN game_translations gt_req ON gt_req.game_id = g.id AND gt_req.language_code = 
        "#,
    );
    qb.push_bind(lang);
    qb.push(" LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa' ");
    qb.push(" LEFT JOIN age_ratings ar ON ar.id = g.age_rating_id ");

    apply_published_filters(&mut qb, filter);
    apply_sort_clause(&mut qb, filter.sort);

    let offset = (filter.page.max(1) - 1) * filter.per_page;
    qb.push(" LIMIT ");
    qb.push_bind(filter.per_page);
    qb.push(" OFFSET ");
    qb.push_bind(offset);

    let rows = qb.build().fetch_all(pool).await?;
    if rows.is_empty() {
        // If page > 1 was requested, run a lightweight count to return accurate total_count
        if filter.page > 1 {
            let mut cqb: QueryBuilder<Sqlite> =
                QueryBuilder::new("SELECT COUNT(*) FROM games g");
            apply_published_filters(&mut cqb, filter);
            let total: i64 = cqb.build_query_scalar().fetch_one(pool).await?;
            return Ok((Vec::new(), total));
        }
        return Ok((Vec::new(), 0));
    }

    let total: i64 = rows[0].get("total_count");
    let game_ids: Vec<i64> = rows.iter().map(|r| r.get("id")).collect();
    let mut plat_map = fetch_platforms_map(pool, &game_ids).await?;

    let items = rows
        .iter()
        .map(|r| {
            let id: i64 = r.get("id");
            let plats = plat_map.remove(&id).unwrap_or_default();
            map_summary_row(r, plats)
        })
        .collect();

    Ok((items, total))
}

pub async fn get_featured_games(
    pool: &SqlitePool,
    lang: &str,
    guest_session_id: Option<i64>,
    limit: i64,
) -> AppResult<Vec<GameSummary>> {
    let filter = GameFilterQuery {
        featured: Some(true),
        page: 1,
        per_page: limit,
        ..Default::default()
    };
    let (items, _) = filter_published_games(pool, &filter, lang, guest_session_id).await?;
    Ok(items)
}

pub async fn get_most_liked_games(
    pool: &SqlitePool,
    lang: &str,
    guest_session_id: Option<i64>,
    limit: i64,
) -> AppResult<Vec<GameSummary>> {
    let filter = GameFilterQuery {
        sort: crate::filters::SortOption::MostLiked,
        page: 1,
        per_page: limit,
        ..Default::default()
    };
    let (items, _) = filter_published_games(pool, &filter, lang, guest_session_id).await?;
    Ok(items)
}

pub async fn list_liked_games_for_session(
    pool: &SqlitePool,
    guest_session_id: i64,
    lang: &str,
) -> AppResult<Vec<GameSummary>> {
    let rows = sqlx::query(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.release_date, g.status, g.is_featured,
               COALESCE(NULLIF(gt_req.title, ''), gt_fa.title, g.slug) AS display_title,
               COALESCE(NULLIF(gt_req.description, ''), gt_fa.description, '') AS display_description,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               (SELECT COUNT(*) FROM game_likes gl2 WHERE gl2.game_id = g.id) AS like_count,
               1 AS is_liked
        FROM game_likes gl
        JOIN games g ON g.id = gl.game_id
        LEFT JOIN game_translations gt_req ON gt_req.game_id = g.id AND gt_req.language_code = ?
        LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa'
        LEFT JOIN age_ratings ar ON ar.id = g.age_rating_id
        WHERE gl.guest_session_id = ? AND g.status = 'published'
        ORDER BY gl.created_at DESC
        "#,
    )
    .bind(lang)
    .bind(guest_session_id)
    .fetch_all(pool)
    .await?;

    let game_ids: Vec<i64> = rows.iter().map(|r| r.get("id")).collect();
    let mut plat_map = fetch_platforms_map(pool, &game_ids).await?;

    Ok(rows
        .iter()
        .map(|r| {
            let id: i64 = r.get("id");
            let plats = plat_map.remove(&id).unwrap_or_default();
            map_summary_row(r, plats)
        })
        .collect())
}

async fn load_game_detail_by_where(
    pool: &SqlitePool,
    where_sql: &str,
    bind_val: &str,
    lang: &str,
    guest_session_id: Option<i64>,
) -> AppResult<GameDetail> {
    let sql = format!(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.age_rating_id, g.release_date,
               g.status, g.is_featured, g.created_at, g.updated_at,
               COALESCE(NULLIF(gt_req.title, ''), gt_fa.title, g.slug) AS display_title,
               COALESCE(NULLIF(gt_req.description, ''), gt_fa.description, '') AS display_description,
               COALESCE(gt_fa.title, '') AS title_fa,
               COALESCE(gt_fa.description, '') AS description_fa,
               COALESCE(gt_en.title, '') AS title_en,
               COALESCE(gt_en.description, '') AS description_en,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id) AS like_count,
               CASE WHEN EXISTS (
                   SELECT 1 FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.guest_session_id = ?
               ) THEN 1 ELSE 0 END AS is_liked
        FROM games g
        LEFT JOIN game_translations gt_req ON gt_req.game_id = g.id AND gt_req.language_code = ?
        LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa'
        LEFT JOIN game_translations gt_en ON gt_en.game_id = g.id AND gt_en.language_code = 'en'
        LEFT JOIN age_ratings ar ON ar.id = g.age_rating_id
        WHERE {where_sql}
        "#
    );

    let row = sqlx::query(&sql)
        .bind(guest_session_id.unwrap_or(-1))
        .bind(lang)
        .bind(bind_val)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound)?;

    let game_id: i64 = row.get("id");
    let mut plat_map = fetch_platforms_map(pool, &[game_id]).await?;
    let platforms = plat_map.remove(&game_id).unwrap_or_default();
    let summary = map_summary_row(&row, platforms);

    let cat_rows = sqlx::query(
        r#"
        SELECT c.id, c.slug, c.image_path, c.is_active, c.display_order,
               COALESCE(t_fa.name, '') AS name_fa, COALESCE(t_fa.description, '') AS description_fa,
               COALESCE(t_en.name, '') AS name_en, COALESCE(t_en.description, '') AS description_en
        FROM game_categories gc
        JOIN categories c ON c.id = gc.category_id
        LEFT JOIN category_translations t_fa ON t_fa.category_id = c.id AND t_fa.language_code = 'fa'
        LEFT JOIN category_translations t_en ON t_en.category_id = c.id AND t_en.language_code = 'en'
        WHERE gc.game_id = ?
        ORDER BY c.display_order ASC, c.id ASC
        "#,
    )
    .bind(game_id)
    .fetch_all(pool)
    .await?;

    let categories = cat_rows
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

    let mode_rows = sqlx::query(
        r#"
        SELECT gm.id, gm.code, gm.is_active, gm.display_order,
               COALESCE(t_fa.name, '') AS name_fa, COALESCE(t_en.name, '') AS name_en
        FROM game_game_modes ggm
        JOIN game_modes gm ON gm.id = ggm.game_mode_id
        LEFT JOIN game_mode_translations t_fa ON t_fa.game_mode_id = gm.id AND t_fa.language_code = 'fa'
        LEFT JOIN game_mode_translations t_en ON t_en.game_mode_id = gm.id AND t_en.language_code = 'en'
        WHERE ggm.game_id = ?
        ORDER BY gm.display_order ASC, gm.id ASC
        "#,
    )
    .bind(game_id)
    .fetch_all(pool)
    .await?;

    let game_modes = mode_rows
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

    let media_rows = sqlx::query(
        r#"
        SELECT id, game_id, media_type, source_type, file_path, external_url, embed_provider,
               embed_id, thumbnail_path, title, alt_text, mime_type, file_size_bytes, display_order
        FROM media_items
        WHERE game_id = ?
        ORDER BY media_type ASC, display_order ASC, id ASC
        "#,
    )
    .bind(game_id)
    .fetch_all(pool)
    .await?;

    let mut images = Vec::new();
    let mut videos = Vec::new();
    for r in media_rows {
        let item = MediaItem {
            id: r.get("id"),
            game_id: r.get("game_id"),
            media_type: r.get("media_type"),
            source_type: r.get("source_type"),
            file_path: r.get("file_path"),
            external_url: r.get("external_url"),
            embed_provider: r.get("embed_provider"),
            embed_id: r.get("embed_id"),
            thumbnail_path: r.get("thumbnail_path"),
            title: r.get("title"),
            alt_text: r.get("alt_text"),
            mime_type: r.get("mime_type"),
            file_size_bytes: r.get("file_size_bytes"),
            display_order: r.get("display_order"),
        };
        if item.media_type == "video" {
            videos.push(item);
        } else {
            images.push(item);
        }
    }

    Ok(GameDetail {
        summary,
        title_fa: row.get("title_fa"),
        description_fa: row.get("description_fa"),
        title_en: row.get("title_en"),
        description_en: row.get("description_en"),
        age_rating_id: row.get("age_rating_id"),
        categories,
        game_modes,
        images,
        videos,
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    })
}

pub async fn get_published_game_by_slug(
    pool: &SqlitePool,
    slug: &str,
    lang: &str,
    guest_session_id: Option<i64>,
) -> AppResult<GameDetail> {
    load_game_detail_by_where(
        pool,
        "g.slug = ? AND g.status = 'published'",
        slug,
        lang,
        guest_session_id,
    )
    .await
}

pub async fn get_admin_game_by_id(pool: &SqlitePool, id: i64) -> AppResult<GameDetail> {
    load_game_detail_by_where(pool, "g.id = ?", &id.to_string(), "fa", None).await
}

pub async fn get_related_games(
    pool: &SqlitePool,
    game_id: i64,
    lang: &str,
    guest_session_id: Option<i64>,
    limit: i64,
) -> AppResult<Vec<GameSummary>> {
    let rows = sqlx::query(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.release_date, g.status, g.is_featured,
               COALESCE(NULLIF(gt_req.title, ''), gt_fa.title, g.slug) AS display_title,
               COALESCE(NULLIF(gt_req.description, ''), gt_fa.description, '') AS display_description,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id) AS like_count,
               CASE WHEN EXISTS (
                   SELECT 1 FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.guest_session_id = ?
               ) THEN 1 ELSE 0 END AS is_liked
        FROM games g
        LEFT JOIN game_translations gt_req ON gt_req.game_id = g.id AND gt_req.language_code = ?
        LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa'
        LEFT JOIN age_ratings ar ON ar.id = g.age_rating_id
        WHERE g.status = 'published'
          AND g.id != ?
          AND EXISTS (
              SELECT 1 FROM game_categories gc1
              JOIN game_categories gc2 ON gc1.category_id = gc2.category_id
              WHERE gc1.game_id = g.id AND gc2.game_id = ?
          )
        ORDER BY g.is_featured DESC, like_count DESC, g.id DESC
        LIMIT ?
        "#,
    )
    .bind(guest_session_id.unwrap_or(-1))
    .bind(lang)
    .bind(game_id)
    .bind(game_id)
    .bind(limit)
    .fetch_all(pool)
    .await?;

    let game_ids: Vec<i64> = rows.iter().map(|r| r.get("id")).collect();
    let mut plat_map = fetch_platforms_map(pool, &game_ids).await?;

    Ok(rows
        .iter()
        .map(|r| {
            let id: i64 = r.get("id");
            let plats = plat_map.remove(&id).unwrap_or_default();
            map_summary_row(r, plats)
        })
        .collect())
}

// --- Admin Game Operations ---

pub async fn list_admin_games(
    pool: &SqlitePool,
    status: Option<&str>,
    q: Option<&str>,
    page: i64,
    per_page: i64,
) -> AppResult<(Vec<GameSummary>, i64)> {
    let mut qb: QueryBuilder<Sqlite> = QueryBuilder::new(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.release_date, g.status, g.is_featured,
               COALESCE(gt_fa.title, g.slug) AS display_title,
               COALESCE(gt_fa.description, '') AS display_description,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id) AS like_count,
               0 AS is_liked,
               COUNT(*) OVER() AS total_count
        FROM games g
        LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa'
        LEFT JOIN age_ratings ar ON ar.id = g.age_rating_id
        WHERE 1=1
        "#,
    );

    if let Some(st) = status.filter(|s| matches!(*s, "draft" | "published" | "archived")) {
        qb.push(" AND g.status = ");
        qb.push_bind(st);
    }
    if let Some(search) = q.map(str::trim).filter(|s| !s.is_empty()) {
        let pat = format!("%{search}%");
        qb.push(" AND (g.slug LIKE ");
        qb.push_bind(pat.clone());
        qb.push(" OR EXISTS (SELECT 1 FROM game_translations gt_s WHERE gt_s.game_id = g.id AND gt_s.title LIKE ");
        qb.push_bind(pat);
        qb.push("))");
    }

    qb.push(" ORDER BY g.updated_at DESC, g.id DESC LIMIT ");
    qb.push_bind(per_page);
    qb.push(" OFFSET ");
    qb.push_bind((page.max(1) - 1) * per_page);

    let rows = qb.build().fetch_all(pool).await?;
    if rows.is_empty() {
        return Ok((Vec::new(), 0));
    }
    let total: i64 = rows[0].get("total_count");
    let ids: Vec<i64> = rows.iter().map(|r| r.get("id")).collect();
    let mut plat_map = fetch_platforms_map(pool, &ids).await?;

    let items = rows
        .iter()
        .map(|r| {
            let id: i64 = r.get("id");
            map_summary_row(r, plat_map.remove(&id).unwrap_or_default())
        })
        .collect();
    Ok((items, total))
}

fn validate_game_publish_gate(
    title_fa: &str,
    ps4_cover: Option<&str>,
    ps5_cover: Option<&str>,
    platform_ids: &[i64],
) -> AppResult<()> {
    if title_fa.trim().is_empty() {
        return Err(AppError::Validation("Persian title is required".to_string()));
    }
    if platform_ids.is_empty() {
        return Err(AppError::Validation(
            "At least one platform (PS4 or PS5) must be selected to publish".to_string(),
        ));
    }
    let has_cover = ps4_cover.is_some_and(|s| !s.is_empty()) || ps5_cover.is_some_and(|s| !s.is_empty());
    if !has_cover {
        return Err(AppError::Validation(
            "At least one cover image (PS4 or PS5) is required to publish".to_string(),
        ));
    }
    Ok(())
}

async fn validate_active_platforms_for_new_assignment(
    pool: &SqlitePool,
    existing_platform_ids: &[i64],
    requested_platform_ids: &[i64],
) -> AppResult<()> {
    for &pid in requested_platform_ids {
        // Historical assignments may remain, but deactivated platforms cannot be newly assigned
        if existing_platform_ids.contains(&pid) {
            continue;
        }
        let active: Option<i64> =
            sqlx::query_scalar("SELECT is_active FROM platforms WHERE id = ?")
                .bind(pid)
                .fetch_optional(pool)
                .await?;
        match active {
            Some(1) => {}
            Some(_) => {
                return Err(AppError::Validation(
                    "Deactivated platforms cannot be selected for new game assignments".to_string(),
                ));
            }
            None => {
                return Err(AppError::Validation(format!("Invalid platform ID: {pid}")));
            }
        }
    }
    Ok(())
}

async fn resolve_game_slug(
    pool: &SqlitePool,
    raw_slug: &str,
    title_en: &str,
    exclude_id: Option<i64>,
) -> AppResult<String> {
    if !raw_slug.trim().is_empty() {
        return validate_slug(raw_slug);
    }
    let base = slugify_from_title(title_en);
    if base.is_empty() {
        return Err(AppError::Validation(
            "English title or a valid slug is required to generate URL slug".to_string(),
        ));
    }
    let mut candidate = base.clone();
    let mut suffix = 2i64;
    loop {
        let exists: Option<i64> = match exclude_id {
            Some(eid) => sqlx::query_scalar("SELECT id FROM games WHERE slug = ? AND id != ?")
                .bind(&candidate)
                .bind(eid)
                .fetch_optional(pool)
                .await?,
            None => sqlx::query_scalar("SELECT id FROM games WHERE slug = ?")
                .bind(&candidate)
                .fetch_optional(pool)
                .await?,
        };
        if exists.is_none() {
            return Ok(candidate);
        }
        candidate = format!("{base}-{suffix}");
        suffix += 1;
    }
}

pub async fn create_game(
    pool: &SqlitePool,
    actor: &AuthAdmin,
    input: GameWriteInput,
) -> AppResult<i64> {
    let slug = resolve_game_slug(pool, &input.slug, &input.title_en, None).await?;
    if input.title_fa.trim().is_empty() || input.description_fa.trim().is_empty() {
        return Err(AppError::Validation(
            "Persian title and Persian description are required".to_string(),
        ));
    }
    if input.status == GameStatus::Published {
        validate_game_publish_gate(
            &input.title_fa,
            input.ps4_cover_path.as_deref(),
            input.ps5_cover_path.as_deref(),
            &input.platform_ids,
        )?;
    }

    validate_active_platforms_for_new_assignment(pool, &[], &input.platform_ids).await?;

    let now = now_sqlite();
    let mut tx = pool.begin().await?;

    let res = sqlx::query(
        r#"
        INSERT INTO games (slug, ps4_cover_path, ps5_cover_path, age_rating_id, release_date, status, is_featured, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(&slug)
    .bind(&input.ps4_cover_path)
    .bind(&input.ps5_cover_path)
    .bind(input.age_rating_id)
    .bind(input.release_date.as_deref().filter(|s| !s.is_empty()))
    .bind(input.status.as_str())
    .bind(if input.is_featured { 1 } else { 0 })
    .bind(&now)
    .bind(&now)
    .execute(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Game slug already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    let game_id = res.last_insert_rowid();

    sqlx::query(
        "INSERT INTO game_translations (game_id, language_code, title, description) VALUES (?, 'fa', ?, ?)",
    )
    .bind(game_id)
    .bind(input.title_fa.trim())
    .bind(input.description_fa.trim())
    .execute(&mut *tx)
    .await?;

    if !input.title_en.trim().is_empty() || !input.description_en.trim().is_empty() {
        sqlx::query(
            "INSERT INTO game_translations (game_id, language_code, title, description) VALUES (?, 'en', ?, ?)",
        )
        .bind(game_id)
        .bind(input.title_en.trim())
        .bind(input.description_en.trim())
        .execute(&mut *tx)
        .await?;
    }

    sync_game_relations(
        &mut tx,
        game_id,
        &input.platform_ids,
        &input.category_ids,
        &input.game_mode_ids,
    )
    .await?;

    tx.commit().await?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_game",
        "game",
        &game_id.to_string(),
        "success",
        &format!("Created game '{slug}' ({})", input.status.as_str()),
    )
    .await;

    Ok(game_id)
}

pub async fn update_game(
    pool: &SqlitePool,
    actor: &AuthAdmin,
    game_id: i64,
    input: GameWriteInput,
) -> AppResult<()> {
    let existing = get_admin_game_by_id(pool, game_id).await?;
    let slug = resolve_game_slug(pool, &input.slug, &input.title_en, Some(game_id)).await?;
    if input.title_fa.trim().is_empty() || input.description_fa.trim().is_empty() {
        return Err(AppError::Validation(
            "Persian title and Persian description are required".to_string(),
        ));
    }

    let final_ps4 = input.ps4_cover_path.or(existing.summary.ps4_cover_path);
    let final_ps5 = input.ps5_cover_path.or(existing.summary.ps5_cover_path);

    if input.status == GameStatus::Published {
        validate_game_publish_gate(
            &input.title_fa,
            final_ps4.as_deref(),
            final_ps5.as_deref(),
            &input.platform_ids,
        )?;
    }

    let existing_pids: Vec<i64> = existing.summary.platforms.iter().map(|p| p.id).collect();
    validate_active_platforms_for_new_assignment(pool, &existing_pids, &input.platform_ids).await?;

    let now = now_sqlite();
    let mut tx = pool.begin().await?;

    sqlx::query(
        r#"
        UPDATE games
        SET slug = ?, ps4_cover_path = ?, ps5_cover_path = ?, age_rating_id = ?,
            release_date = ?, status = ?, is_featured = ?, updated_at = ?
        WHERE id = ?
        "#,
    )
    .bind(&slug)
    .bind(&final_ps4)
    .bind(&final_ps5)
    .bind(input.age_rating_id)
    .bind(input.release_date.as_deref().filter(|s| !s.is_empty()))
    .bind(input.status.as_str())
    .bind(if input.is_featured { 1 } else { 0 })
    .bind(&now)
    .bind(game_id)
    .execute(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Game slug already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    sqlx::query(
        r#"
        INSERT INTO game_translations (game_id, language_code, title, description)
        VALUES (?, 'fa', ?, ?)
        ON CONFLICT(game_id, language_code) DO UPDATE SET title = excluded.title, description = excluded.description
        "#,
    )
    .bind(game_id)
    .bind(input.title_fa.trim())
    .bind(input.description_fa.trim())
    .execute(&mut *tx)
    .await?;

    if !input.title_en.trim().is_empty() || !input.description_en.trim().is_empty() {
        sqlx::query(
            r#"
            INSERT INTO game_translations (game_id, language_code, title, description)
            VALUES (?, 'en', ?, ?)
            ON CONFLICT(game_id, language_code) DO UPDATE SET title = excluded.title, description = excluded.description
            "#,
        )
        .bind(game_id)
        .bind(input.title_en.trim())
        .bind(input.description_en.trim())
        .execute(&mut *tx)
        .await?;
    } else {
        sqlx::query("DELETE FROM game_translations WHERE game_id = ? AND language_code = 'en'")
            .bind(game_id)
            .execute(&mut *tx)
            .await?;
    }

    sync_game_relations(
        &mut tx,
        game_id,
        &input.platform_ids,
        &input.category_ids,
        &input.game_mode_ids,
    )
    .await?;

    tx.commit().await?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_game",
        "game",
        &game_id.to_string(),
        "success",
        &format!("Updated game '{slug}' ({})", input.status.as_str()),
    )
    .await;

    Ok(())
}

async fn sync_game_relations(
    tx: &mut sqlx::Transaction<'_, Sqlite>,
    game_id: i64,
    platform_ids: &[i64],
    category_ids: &[i64],
    mode_ids: &[i64],
) -> AppResult<()> {
    sqlx::query("DELETE FROM game_platforms WHERE game_id = ?")
        .bind(game_id)
        .execute(&mut **tx)
        .await?;
    for pid in platform_ids {
        sqlx::query("INSERT OR IGNORE INTO game_platforms (game_id, platform_id) VALUES (?, ?)")
            .bind(game_id)
            .bind(pid)
            .execute(&mut **tx)
            .await?;
    }

    sqlx::query("DELETE FROM game_categories WHERE game_id = ?")
        .bind(game_id)
        .execute(&mut **tx)
        .await?;
    for cid in category_ids {
        sqlx::query("INSERT OR IGNORE INTO game_categories (game_id, category_id) VALUES (?, ?)")
            .bind(game_id)
            .bind(cid)
            .execute(&mut **tx)
            .await?;
    }

    sqlx::query("DELETE FROM game_game_modes WHERE game_id = ?")
        .bind(game_id)
        .execute(&mut **tx)
        .await?;
    for mid in mode_ids {
        sqlx::query("INSERT OR IGNORE INTO game_game_modes (game_id, game_mode_id) VALUES (?, ?)")
            .bind(game_id)
            .bind(mid)
            .execute(&mut **tx)
            .await?;
    }
    Ok(())
}

pub async fn set_game_status(
    pool: &SqlitePool,
    actor: &AuthAdmin,
    game_id: i64,
    new_status: GameStatus,
) -> AppResult<()> {
    let detail = get_admin_game_by_id(pool, game_id).await?;
    if new_status == GameStatus::Published {
        let pids: Vec<i64> = detail.summary.platforms.iter().map(|p| p.id).collect();
        validate_game_publish_gate(
            &detail.title_fa,
            detail.summary.ps4_cover_path.as_deref(),
            detail.summary.ps5_cover_path.as_deref(),
            &pids,
        )?;
    }
    let now = now_sqlite();
    sqlx::query("UPDATE games SET status = ?, updated_at = ? WHERE id = ?")
        .bind(new_status.as_str())
        .bind(&now)
        .bind(game_id)
        .execute(pool)
        .await?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "change_game_status",
        "game",
        &game_id.to_string(),
        "success",
        &format!("Changed status to {}", new_status.as_str()),
    )
    .await;
    Ok(())
}

pub async fn toggle_game_featured(
    pool: &SqlitePool,
    actor: &AuthAdmin,
    game_id: i64,
) -> AppResult<bool> {
    let current: Option<i64> = sqlx::query_scalar("SELECT is_featured FROM games WHERE id = ?")
        .bind(game_id)
        .fetch_optional(pool)
        .await?;
    let current = current.ok_or(AppError::NotFound)?;
    let next = current != 1;
    let now = now_sqlite();
    sqlx::query("UPDATE games SET is_featured = ?, updated_at = ? WHERE id = ?")
        .bind(if next { 1 } else { 0 })
        .bind(&now)
        .bind(game_id)
        .execute(pool)
        .await?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "toggle_game_featured",
        "game",
        &game_id.to_string(),
        "success",
        &format!("Set is_featured={next}"),
    )
    .await;
    Ok(next)
}

/// Permanently deletes a game and its stored media files. Restricted strictly to Super Admin.
pub async fn delete_game_permanently(
    pool: &SqlitePool,
    uploads_dir: &Path,
    actor: &AuthAdmin,
    game_id: i64,
) -> AppResult<()> {
    if !actor.is_super_admin() {
        return Err(AppError::Forbidden);
    }
    let detail = get_admin_game_by_id(pool, game_id).await?;

    sqlx::query("DELETE FROM games WHERE id = ?")
        .bind(game_id)
        .execute(pool)
        .await?;

    if let Some(p) = &detail.summary.ps4_cover_path {
        delete_stored_file(uploads_dir, p).await;
    }
    if let Some(p) = &detail.summary.ps5_cover_path {
        delete_stored_file(uploads_dir, p).await;
    }
    for m in detail.images.iter().chain(detail.videos.iter()) {
        if let Some(p) = &m.file_path {
            delete_stored_file(uploads_dir, p).await;
        }
        if let Some(p) = &m.thumbnail_path {
            delete_stored_file(uploads_dir, p).await;
        }
    }

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "delete_game_permanently",
        "game",
        &game_id.to_string(),
        "success",
        &format!("Permanently deleted game '{}'", detail.summary.slug),
    )
    .await;
    Ok(())
}

// --- Media Items ---

#[allow(clippy::too_many_arguments)]
pub async fn add_uploaded_media(
    pool: &SqlitePool,
    actor: &AuthAdmin,
    game_id: i64,
    media_type: &str,
    file_path: &str,
    thumbnail_path: Option<&str>,
    title: &str,
    alt_text: &str,
    mime_type: &str,
    file_size_bytes: i64,
) -> AppResult<i64> {
    let exists: Option<i64> = sqlx::query_scalar("SELECT id FROM games WHERE id = ?")
        .bind(game_id)
        .fetch_optional(pool)
        .await?;
    if exists.is_none() {
        return Err(AppError::NotFound);
    }

    let next_order: i64 = sqlx::query_scalar(
        "SELECT COALESCE(MAX(display_order), 0) + 1 FROM media_items WHERE game_id = ? AND media_type = ?",
    )
    .bind(game_id)
    .bind(media_type)
    .fetch_one(pool)
    .await?;

    let now = now_sqlite();
    let res = sqlx::query(
        r#"
        INSERT INTO media_items
            (game_id, media_type, source_type, file_path, thumbnail_path, title, alt_text, mime_type, file_size_bytes, display_order, created_at)
        VALUES (?, ?, 'uploaded_file', ?, ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(game_id)
    .bind(media_type)
    .bind(file_path)
    .bind(thumbnail_path)
    .bind(title.trim())
    .bind(alt_text.trim())
    .bind(mime_type)
    .bind(file_size_bytes)
    .bind(next_order)
    .bind(&now)
    .execute(pool)
    .await?;

    let id = res.last_insert_rowid();
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "add_media_upload",
        "media_item",
        &id.to_string(),
        "success",
        &format!("Added uploaded {media_type} to game {game_id}"),
    )
    .await;
    Ok(id)
}

pub async fn add_external_video(
    pool: &SqlitePool,
    actor: &AuthAdmin,
    game_id: i64,
    raw_url: &str,
    title: &str,
    thumbnail_path: Option<&str>,
) -> AppResult<i64> {
    let exists: Option<i64> = sqlx::query_scalar("SELECT id FROM games WHERE id = ?")
        .bind(game_id)
        .fetch_optional(pool)
        .await?;
    if exists.is_none() {
        return Err(AppError::NotFound);
    }

    let embed = parse_external_video_url(raw_url)?;
    let next_order: i64 = sqlx::query_scalar(
        "SELECT COALESCE(MAX(display_order), 0) + 1 FROM media_items WHERE game_id = ? AND media_type = 'video'",
    )
    .bind(game_id)
    .fetch_one(pool)
    .await?;

    let now = now_sqlite();
    let res = sqlx::query(
        r#"
        INSERT INTO media_items
            (game_id, media_type, source_type, external_url, embed_provider, embed_id, thumbnail_path, title, display_order, created_at)
        VALUES (?, 'video', 'external_url', ?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(game_id)
    .bind(&embed.canonical_url)
    .bind(embed.provider)
    .bind(&embed.embed_id)
    .bind(thumbnail_path)
    .bind(title.trim())
    .bind(next_order)
    .bind(&now)
    .execute(pool)
    .await?;

    let id = res.last_insert_rowid();
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "add_external_video",
        "media_item",
        &id.to_string(),
        "success",
        &format!("Added {} video to game {game_id}", embed.provider),
    )
    .await;
    Ok(id)
}

pub async fn reorder_media(
    pool: &SqlitePool,
    actor: &AuthAdmin,
    game_id: i64,
    ordered_ids: &[i64],
) -> AppResult<()> {
    let mut tx = pool.begin().await?;
    for (idx, media_id) in ordered_ids.iter().enumerate() {
        sqlx::query("UPDATE media_items SET display_order = ? WHERE id = ? AND game_id = ?")
            .bind((idx + 1) as i64)
            .bind(media_id)
            .bind(game_id)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "reorder_media",
        "game",
        &game_id.to_string(),
        "success",
        &format!("Reordered {} media items", ordered_ids.len()),
    )
    .await;
    Ok(())
}

pub async fn delete_media(
    pool: &SqlitePool,
    uploads_dir: &Path,
    actor: &AuthAdmin,
    media_id: i64,
) -> AppResult<()> {
    let row = sqlx::query("SELECT game_id, file_path, thumbnail_path FROM media_items WHERE id = ?")
        .bind(media_id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound)?;

    let game_id: i64 = row.get("game_id");
    let file_path: Option<String> = row.get("file_path");
    let thumb_path: Option<String> = row.get("thumbnail_path");

    sqlx::query("DELETE FROM media_items WHERE id = ?")
        .bind(media_id)
        .execute(pool)
        .await?;

    if let Some(p) = file_path {
        delete_stored_file(uploads_dir, &p).await;
    }
    if let Some(p) = thumb_path {
        delete_stored_file(uploads_dir, &p).await;
    }

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "delete_media",
        "media_item",
        &media_id.to_string(),
        "success",
        &format!("Deleted media item from game {game_id}"),
    )
    .await;
    Ok(())
}

pub async fn get_dashboard_stats(pool: &SqlitePool) -> AppResult<DashboardStats> {
    let total_games: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM games")
        .fetch_one(pool)
        .await?;
    let published_games: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM games WHERE status = 'published'")
            .fetch_one(pool)
            .await?;
    let draft_games: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM games WHERE status = 'draft'")
        .fetch_one(pool)
        .await?;
    let archived_games: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM games WHERE status = 'archived'")
            .fetch_one(pool)
            .await?;
    let total_likes: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM game_likes")
        .fetch_one(pool)
        .await?;
    let active_categories: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM categories WHERE is_active = 1")
            .fetch_one(pool)
            .await?;

    let top_liked = get_most_liked_games(pool, "fa", None, 5).await?;

    Ok(DashboardStats {
        total_games,
        published_games,
        draft_games,
        archived_games,
        total_likes,
        active_categories,
        top_liked,
    })
}

pub fn available_age_rating_list_unused_marker(_: Vec<AgeRating>) {}
