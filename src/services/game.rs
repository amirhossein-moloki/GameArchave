use std::collections::HashMap;

use chrono::{DateTime, NaiveDate, Utc};
use sqlx::{PgPool, Postgres, QueryBuilder, Row};

use crate::auth::AuthAdmin;
use crate::error::{AppError, AppResult};
use crate::filters::{apply_published_filters, apply_sort_clause, GameFilterQuery};
use crate::media::{parse_external_video_url, MediaStorage};
use crate::models::{
    AgeRating, Category, GameDetail, GameMode, GameStatus, GameSummary, MediaItem, Platform,
};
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
    pub company_id: Option<i64>,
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

fn parse_release_date(raw: Option<&str>) -> AppResult<Option<NaiveDate>> {
    let Some(s) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    NaiveDate::parse_from_str(s, "%Y-%m-%d")
        .map(Some)
        .map_err(|_| AppError::Validation("release_date must be YYYY-MM-DD".to_string()))
}

/// Fetches platforms for a batch of game IDs in one query to avoid N+1 overhead.
async fn fetch_platforms_map(
    pool: &PgPool,
    game_ids: &[i64],
) -> AppResult<HashMap<i64, Vec<Platform>>> {
    let mut map: HashMap<i64, Vec<Platform>> = HashMap::new();
    if game_ids.is_empty() {
        return Ok(map);
    }

    let mut qb: QueryBuilder<Postgres> = QueryBuilder::new(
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
            is_active: r.get("is_active"),
            display_order: r.get::<i32, _>("display_order") as i64,
        });
    }
    Ok(map)
}

fn filter_platforms_for_store(
    platforms: Vec<Platform>,
    has_ps4: Option<bool>,
    has_ps5: Option<bool>,
) -> Vec<Platform> {
    match (has_ps4, has_ps5) {
        (Some(p4), Some(p5)) => platforms
            .into_iter()
            .filter(|p| match p.code.as_str() {
                "ps4" => p4,
                "ps5" => p5,
                _ => true,
            })
            .collect(),
        _ => platforms,
    }
}

fn map_summary_row(
    r: &sqlx::postgres::PgRow,
    platforms: Vec<Platform>,
    has_ps4: Option<bool>,
    has_ps5: Option<bool>,
) -> GameSummary {
    let release_date: Option<NaiveDate> = r.get("release_date");
    let platforms = filter_platforms_for_store(platforms, has_ps4, has_ps5);
    GameSummary {
        id: r.get("id"),
        slug: r.get("slug"),
        title: r.get("display_title"),
        description: r.get("display_description"),
        ps4_cover_path: r.get("ps4_cover_path"),
        ps5_cover_path: r.get("ps5_cover_path"),
        age_rating_label: r.get("age_rating_label"),
        age_rating_code: r.get("age_rating_code"),
        company_id: r.try_get("company_id").unwrap_or(None),
        company_slug: r.try_get("company_slug").unwrap_or(None),
        company_name: r.try_get("company_name").unwrap_or(None),
        release_date: release_date.map(|d| d.format("%Y-%m-%d").to_string()),
        status: r.get("status"),
        is_featured: r.get("is_featured"),
        like_count: r.get("like_count"),
        is_liked: r.get("is_liked"),
        platforms,
        has_ps4,
        has_ps5,
    }
}

pub async fn filter_published_games(
    pool: &PgPool,
    filter: &GameFilterQuery,
    lang: &str,
    guest_session_id: Option<i64>,
    store_id: Option<i64>,
) -> AppResult<(Vec<GameSummary>, i64)> {
    let mut qb: QueryBuilder<Postgres> = QueryBuilder::new(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.release_date, g.status, g.is_featured, g.company_id,
               COALESCE(NULLIF(gt_req.title, ''), gt_fa.title, g.slug) AS display_title,
               COALESCE(NULLIF(gt_req.description, ''), gt_fa.description, '') AS display_description,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               comp.slug AS company_slug,
        "#,
    );
    if lang == "en" {
        qb.push(" COALESCE(NULLIF(comp.name_en, ''), comp.name_fa) AS company_name, ");
    } else {
        qb.push(" COALESCE(NULLIF(comp.name_fa, ''), comp.name_en) AS company_name, ");
    }

    if let Some(sid) = store_id {
        qb.push(" sg.has_ps4 AS store_has_ps4, sg.has_ps5 AS store_has_ps5, ");
        qb.push(" (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id AND gl.store_id = ");
        qb.push_bind(sid);
        qb.push(") AS like_count, ");
        qb.push(" EXISTS (SELECT 1 FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.store_id = ");
        qb.push_bind(sid);
        qb.push(" AND gl2.guest_session_id = ");
        qb.push_bind(guest_session_id.unwrap_or(-1));
        qb.push(") AS is_liked, ");
    } else {
        qb.push(" (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id) AS like_count, ");
        qb.push(" EXISTS (SELECT 1 FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.guest_session_id = ");
        qb.push_bind(guest_session_id.unwrap_or(-1));
        qb.push(") AS is_liked, ");
    }

    qb.push(
        r#"
               COUNT(*) OVER() AS total_count
        FROM games g
        "#,
    );

    if store_id.is_some() {
        qb.push(" JOIN store_games sg ON sg.game_id = g.id ");
    }

    qb.push(" LEFT JOIN game_translations gt_req ON gt_req.game_id = g.id AND gt_req.language_code = ");
    qb.push_bind(lang);
    qb.push(" LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa' ");
    qb.push(" LEFT JOIN age_ratings ar ON ar.id = g.age_rating_id ");
    qb.push(" LEFT JOIN companies comp ON comp.id = g.company_id ");

    apply_published_filters(&mut qb, filter, store_id);
    apply_sort_clause(&mut qb, filter.sort);

    let offset = (filter.page.max(1) - 1) * filter.per_page;
    qb.push(" LIMIT ");
    qb.push_bind(filter.per_page);
    qb.push(" OFFSET ");
    qb.push_bind(offset);

    let rows = qb.build().fetch_all(pool).await?;
    if rows.is_empty() {
        if filter.page > 1 {
            let mut cqb: QueryBuilder<Postgres> = if store_id.is_some() {
                QueryBuilder::new("SELECT COUNT(*) FROM games g JOIN store_games sg ON sg.game_id = g.id")
            } else {
                QueryBuilder::new("SELECT COUNT(*) FROM games g")
            };
            apply_published_filters(&mut cqb, filter, store_id);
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
            let (has_ps4, has_ps5) = if store_id.is_some() {
                (
                    Some(r.get::<bool, _>("store_has_ps4")),
                    Some(r.get::<bool, _>("store_has_ps5")),
                )
            } else {
                (None, None)
            };
            map_summary_row(r, plats, has_ps4, has_ps5)
        })
        .collect();

    Ok((items, total))
}

pub async fn get_featured_games(
    pool: &PgPool,
    lang: &str,
    guest_session_id: Option<i64>,
    store_id: Option<i64>,
    limit: i64,
) -> AppResult<Vec<GameSummary>> {
    let filter = GameFilterQuery {
        featured: Some(true),
        page: 1,
        per_page: limit,
        ..Default::default()
    };
    let (items, _) =
        filter_published_games(pool, &filter, lang, guest_session_id, store_id).await?;
    Ok(items)
}

pub async fn get_most_liked_games(
    pool: &PgPool,
    lang: &str,
    guest_session_id: Option<i64>,
    store_id: Option<i64>,
    limit: i64,
) -> AppResult<Vec<GameSummary>> {
    let filter = GameFilterQuery {
        sort: crate::filters::SortOption::MostLiked,
        page: 1,
        per_page: limit,
        ..Default::default()
    };
    let (items, _) =
        filter_published_games(pool, &filter, lang, guest_session_id, store_id).await?;
    Ok(items)
}

pub async fn list_liked_games_for_session(
    pool: &PgPool,
    guest_session_id: i64,
    store_id: i64,
    lang: &str,
) -> AppResult<Vec<GameSummary>> {
    let rows = sqlx::query(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.release_date, g.status, g.is_featured,
               sg.has_ps4 AS store_has_ps4, sg.has_ps5 AS store_has_ps5,
               COALESCE(NULLIF(gt_req.title, ''), gt_fa.title, g.slug) AS display_title,
               COALESCE(NULLIF(gt_req.description, ''), gt_fa.description, '') AS display_description,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               (SELECT COUNT(*) FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.store_id = $1) AS like_count,
               TRUE AS is_liked
        FROM game_likes gl
        JOIN games g ON g.id = gl.game_id
        JOIN store_games sg ON sg.game_id = g.id AND sg.store_id = $1 AND sg.is_available = TRUE
        LEFT JOIN game_translations gt_req ON gt_req.game_id = g.id AND gt_req.language_code = $2
        LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa'
        LEFT JOIN age_ratings ar ON ar.id = g.age_rating_id
        WHERE gl.guest_session_id = $3 AND gl.store_id = $1 AND g.status = 'published'
        ORDER BY gl.created_at DESC
        "#,
    )
    .bind(store_id)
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
            map_summary_row(
                r,
                plats,
                Some(r.get("store_has_ps4")),
                Some(r.get("store_has_ps5")),
            )
        })
        .collect())
}

async fn load_game_detail_internal(
    pool: &PgPool,
    store_id: Option<i64>,
    slug_or_id: EitherSlugOrId<'_>,
    lang: &str,
    guest_session_id: Option<i64>,
) -> AppResult<GameDetail> {
    let mut qb: QueryBuilder<Postgres> = QueryBuilder::new(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.age_rating_id, g.company_id, g.release_date,
               g.status, g.is_featured, g.created_at, g.updated_at,
               COALESCE(NULLIF(gt_req.title, ''), gt_fa.title, g.slug) AS display_title,
               COALESCE(NULLIF(gt_req.description, ''), gt_fa.description, '') AS display_description,
               COALESCE(gt_fa.title, '') AS title_fa,
               COALESCE(gt_fa.description, '') AS description_fa,
               COALESCE(gt_en.title, '') AS title_en,
               COALESCE(gt_en.description, '') AS description_en,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               comp.slug AS company_slug,
        "#,
    );
    if lang == "en" {
        qb.push(" COALESCE(NULLIF(comp.name_en, ''), comp.name_fa) AS company_name, ");
    } else {
        qb.push(" COALESCE(NULLIF(comp.name_fa, ''), comp.name_en) AS company_name, ");
    }

    if let Some(sid) = store_id {
        qb.push(" sg.has_ps4 AS store_has_ps4, sg.has_ps5 AS store_has_ps5, ");
        qb.push(" (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id AND gl.store_id = ");
        qb.push_bind(sid);
        qb.push(") AS like_count, ");
        qb.push(" EXISTS (SELECT 1 FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.store_id = ");
        qb.push_bind(sid);
        qb.push(" AND gl2.guest_session_id = ");
        qb.push_bind(guest_session_id.unwrap_or(-1));
        qb.push(") AS is_liked ");
    } else {
        qb.push(" (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id) AS like_count, ");
        qb.push(" EXISTS (SELECT 1 FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.guest_session_id = ");
        qb.push_bind(guest_session_id.unwrap_or(-1));
        qb.push(") AS is_liked ");
    }

    qb.push(" FROM games g ");
    if let Some(sid) = store_id {
        qb.push(" JOIN store_games sg ON sg.game_id = g.id AND sg.store_id = ");
        qb.push_bind(sid);
        qb.push(" AND sg.is_available = TRUE ");
    }
    qb.push(" LEFT JOIN game_translations gt_req ON gt_req.game_id = g.id AND gt_req.language_code = ");
    qb.push_bind(lang);
    qb.push(" LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa' ");
    qb.push(" LEFT JOIN game_translations gt_en ON gt_en.game_id = g.id AND gt_en.language_code = 'en' ");
    qb.push(" LEFT JOIN age_ratings ar ON ar.id = g.age_rating_id ");
    qb.push(" LEFT JOIN companies comp ON comp.id = g.company_id ");

    match slug_or_id {
        EitherSlugOrId::Slug(slug) => {
            qb.push(" WHERE g.slug = ");
            qb.push_bind(slug);
            qb.push(" AND g.status = 'published'");
        }
        EitherSlugOrId::Id(id) => {
            qb.push(" WHERE g.id = ");
            qb.push_bind(id);
        }
    }

    let row = qb
        .build()
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound)?;

    let game_id: i64 = row.get("id");
    let mut plat_map = fetch_platforms_map(pool, &[game_id]).await?;
    let platforms = plat_map.remove(&game_id).unwrap_or_default();
    let (has_ps4, has_ps5) = if store_id.is_some() {
        (
            Some(row.get::<bool, _>("store_has_ps4")),
            Some(row.get::<bool, _>("store_has_ps5")),
        )
    } else {
        (None, None)
    };
    let summary = map_summary_row(&row, platforms, has_ps4, has_ps5);

    let cat_rows = sqlx::query(
        r#"
        SELECT c.id, c.slug, c.image_path, c.is_active, c.display_order,
               COALESCE(t_fa.name, '') AS name_fa, COALESCE(t_fa.description, '') AS description_fa,
               COALESCE(t_en.name, '') AS name_en, COALESCE(t_en.description, '') AS description_en
        FROM game_categories gc
        JOIN categories c ON c.id = gc.category_id
        LEFT JOIN category_translations t_fa ON t_fa.category_id = c.id AND t_fa.language_code = 'fa'
        LEFT JOIN category_translations t_en ON t_en.category_id = c.id AND t_en.language_code = 'en'
        WHERE gc.game_id = $1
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
            is_active: r.get("is_active"),
            display_order: r.get::<i32, _>("display_order") as i64,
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
        WHERE ggm.game_id = $1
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
            is_active: r.get("is_active"),
            display_order: r.get::<i32, _>("display_order") as i64,
            name_fa: r.get("name_fa"),
            name_en: r.get("name_en"),
        })
        .collect();

    let media_rows = sqlx::query(
        r#"
        SELECT id, game_id, media_type, source_type, file_path, external_url, embed_provider,
               embed_id, thumbnail_path, title, alt_text, mime_type, file_size_bytes, display_order
        FROM media_items
        WHERE game_id = $1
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
            display_order: r.get::<i32, _>("display_order") as i64,
        };
        if item.media_type == "video" {
            videos.push(item);
        } else {
            images.push(item);
        }
    }

    let created_at: DateTime<Utc> = row.get("created_at");
    let updated_at: DateTime<Utc> = row.get("updated_at");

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
        created_at: created_at.to_rfc3339(),
        updated_at: updated_at.to_rfc3339(),
    })
}

enum EitherSlugOrId<'a> {
    Slug(&'a str),
    Id(i64),
}

pub async fn get_published_game_by_slug(
    pool: &PgPool,
    slug: &str,
    lang: &str,
    guest_session_id: Option<i64>,
    store_id: Option<i64>,
) -> AppResult<GameDetail> {
    load_game_detail_internal(
        pool,
        store_id,
        EitherSlugOrId::Slug(slug),
        lang,
        guest_session_id,
    )
    .await
}

pub async fn get_admin_game_by_id(pool: &PgPool, id: i64) -> AppResult<GameDetail> {
    load_game_detail_internal(pool, None, EitherSlugOrId::Id(id), "fa", None).await
}

pub async fn get_related_games(
    pool: &PgPool,
    game_id: i64,
    lang: &str,
    guest_session_id: Option<i64>,
    store_id: Option<i64>,
    limit: i64,
) -> AppResult<Vec<GameSummary>> {
    let mut qb: QueryBuilder<Postgres> = QueryBuilder::new(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.release_date, g.status, g.is_featured, g.company_id,
               COALESCE(NULLIF(gt_req.title, ''), gt_fa.title, g.slug) AS display_title,
               COALESCE(NULLIF(gt_req.description, ''), gt_fa.description, '') AS display_description,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               comp.slug AS company_slug,
        "#,
    );
    if lang == "en" {
        qb.push(" COALESCE(NULLIF(comp.name_en, ''), comp.name_fa) AS company_name, ");
    } else {
        qb.push(" COALESCE(NULLIF(comp.name_fa, ''), comp.name_en) AS company_name, ");
    }

    if let Some(sid) = store_id {
        qb.push(" sg.has_ps4 AS store_has_ps4, sg.has_ps5 AS store_has_ps5, ");
        qb.push(" (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id AND gl.store_id = ");
        qb.push_bind(sid);
        qb.push(") AS like_count, ");
        qb.push(" EXISTS (SELECT 1 FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.store_id = ");
        qb.push_bind(sid);
        qb.push(" AND gl2.guest_session_id = ");
        qb.push_bind(guest_session_id.unwrap_or(-1));
        qb.push(") AS is_liked ");
    } else {
        qb.push(" (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id) AS like_count, ");
        qb.push(" EXISTS (SELECT 1 FROM game_likes gl2 WHERE gl2.game_id = g.id AND gl2.guest_session_id = ");
        qb.push_bind(guest_session_id.unwrap_or(-1));
        qb.push(") AS is_liked ");
    }

    qb.push(" FROM games g ");
    if let Some(sid) = store_id {
        qb.push(" JOIN store_games sg ON sg.game_id = g.id AND sg.store_id = ");
        qb.push_bind(sid);
        qb.push(" AND sg.is_available = TRUE ");
    }
    qb.push(" LEFT JOIN game_translations gt_req ON gt_req.game_id = g.id AND gt_req.language_code = ");
    qb.push_bind(lang);
    qb.push(" LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa' ");
    qb.push(" LEFT JOIN age_ratings ar ON ar.id = g.age_rating_id ");
    qb.push(" LEFT JOIN companies comp ON comp.id = g.company_id ");
    qb.push(" WHERE g.status = 'published' AND g.id != ");
    qb.push_bind(game_id);
    qb.push(
        " AND EXISTS (SELECT 1 FROM game_categories gc1 JOIN game_categories gc2 ON gc1.category_id = gc2.category_id WHERE gc1.game_id = g.id AND gc2.game_id = ",
    );
    qb.push_bind(game_id);
    qb.push(") ORDER BY g.is_featured DESC, like_count DESC, g.id DESC LIMIT ");
    qb.push_bind(limit);

    let rows = qb.build().fetch_all(pool).await?;
    let game_ids: Vec<i64> = rows.iter().map(|r| r.get("id")).collect();
    let mut plat_map = fetch_platforms_map(pool, &game_ids).await?;

    Ok(rows
        .iter()
        .map(|r| {
            let id: i64 = r.get("id");
            let plats = plat_map.remove(&id).unwrap_or_default();
            let (has_ps4, has_ps5) = if store_id.is_some() {
                (
                    Some(r.get::<bool, _>("store_has_ps4")),
                    Some(r.get::<bool, _>("store_has_ps5")),
                )
            } else {
                (None, None)
            };
            map_summary_row(r, plats, has_ps4, has_ps5)
        })
        .collect())
}

// --- Admin Game Operations ---

pub async fn list_admin_games(
    pool: &PgPool,
    status: Option<&str>,
    q: Option<&str>,
    page: i64,
    per_page: i64,
) -> AppResult<(Vec<GameSummary>, i64)> {
    let mut qb: QueryBuilder<Postgres> = QueryBuilder::new(
        r#"
        SELECT g.id, g.slug, g.ps4_cover_path, g.ps5_cover_path, g.release_date, g.status, g.is_featured,
               COALESCE(gt_fa.title, g.slug) AS display_title,
               COALESCE(gt_fa.description, '') AS display_description,
               ar.label AS age_rating_label, ar.code AS age_rating_code,
               (SELECT COUNT(*) FROM game_likes gl WHERE gl.game_id = g.id) AS like_count,
               FALSE AS is_liked,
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
        qb.push(" AND (g.slug ILIKE ");
        qb.push_bind(pat.clone());
        qb.push(" OR EXISTS (SELECT 1 FROM game_translations gt_s WHERE gt_s.game_id = g.id AND gt_s.title ILIKE ");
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
            map_summary_row(r, plat_map.remove(&id).unwrap_or_default(), None, None)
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
    let has_cover =
        ps4_cover.is_some_and(|s| !s.is_empty()) || ps5_cover.is_some_and(|s| !s.is_empty());
    if !has_cover {
        return Err(AppError::Validation(
            "At least one cover image (PS4 or PS5) is required to publish".to_string(),
        ));
    }
    Ok(())
}

async fn validate_active_platforms_for_new_assignment(
    pool: &PgPool,
    existing_platform_ids: &[i64],
    requested_platform_ids: &[i64],
) -> AppResult<()> {
    for &pid in requested_platform_ids {
        if existing_platform_ids.contains(&pid) {
            continue;
        }
        let active: Option<bool> =
            sqlx::query_scalar("SELECT is_active FROM platforms WHERE id = $1")
                .bind(pid)
                .fetch_optional(pool)
                .await?;
        match active {
            Some(true) => {}
            Some(false) => {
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
    pool: &PgPool,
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
            Some(eid) => sqlx::query_scalar("SELECT id FROM games WHERE slug = $1 AND id != $2")
                .bind(&candidate)
                .bind(eid)
                .fetch_optional(pool)
                .await?,
            None => sqlx::query_scalar("SELECT id FROM games WHERE slug = $1")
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
    pool: &PgPool,
    actor: &AuthAdmin,
    input: GameWriteInput,
) -> AppResult<i64> {
    actor.require_platform_admin()?;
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
    let release_date = parse_release_date(input.release_date.as_deref())?;

    let mut tx = pool.begin().await?;

    let game_id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO games (slug, ps4_cover_path, ps5_cover_path, age_rating_id, company_id, release_date, status, is_featured, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
        RETURNING id
        "#,
    )
    .bind(&slug)
    .bind(&input.ps4_cover_path)
    .bind(&input.ps5_cover_path)
    .bind(input.age_rating_id)
    .bind(input.company_id)
    .bind(release_date)
    .bind(input.status.as_str())
    .bind(input.is_featured)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Game slug already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    sqlx::query(
        "INSERT INTO game_translations (game_id, language_code, title, description) VALUES ($1, 'fa', $2, $3)",
    )
    .bind(game_id)
    .bind(input.title_fa.trim())
    .bind(input.description_fa.trim())
    .execute(&mut *tx)
    .await?;

    if !input.title_en.trim().is_empty() || !input.description_en.trim().is_empty() {
        sqlx::query(
            "INSERT INTO game_translations (game_id, language_code, title, description) VALUES ($1, 'en', $2, $3)",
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
    pool: &PgPool,
    actor: &AuthAdmin,
    game_id: i64,
    input: GameWriteInput,
) -> AppResult<()> {
    actor.require_platform_admin()?;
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
    let release_date = parse_release_date(input.release_date.as_deref())?;

    let mut tx = pool.begin().await?;

    sqlx::query(
        r#"
        UPDATE games
        SET slug = $1, ps4_cover_path = $2, ps5_cover_path = $3, age_rating_id = $4, company_id = $5,
            release_date = $6, status = $7, is_featured = $8, updated_at = NOW()
        WHERE id = $9
        "#,
    )
    .bind(&slug)
    .bind(&final_ps4)
    .bind(&final_ps5)
    .bind(input.age_rating_id)
    .bind(input.company_id)
    .bind(release_date)
    .bind(input.status.as_str())
    .bind(input.is_featured)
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
        VALUES ($1, 'fa', $2, $3)
        ON CONFLICT(game_id, language_code) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description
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
            VALUES ($1, 'en', $2, $3)
            ON CONFLICT(game_id, language_code) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description
            "#,
        )
        .bind(game_id)
        .bind(input.title_en.trim())
        .bind(input.description_en.trim())
        .execute(&mut *tx)
        .await?;
    } else {
        sqlx::query("DELETE FROM game_translations WHERE game_id = $1 AND language_code = 'en'")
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
    tx: &mut sqlx::Transaction<'_, Postgres>,
    game_id: i64,
    platform_ids: &[i64],
    category_ids: &[i64],
    mode_ids: &[i64],
) -> AppResult<()> {
    sqlx::query("DELETE FROM game_platforms WHERE game_id = $1")
        .bind(game_id)
        .execute(&mut **tx)
        .await?;
    for pid in platform_ids {
        sqlx::query(
            "INSERT INTO game_platforms (game_id, platform_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        )
        .bind(game_id)
        .bind(pid)
        .execute(&mut **tx)
        .await?;
    }

    sqlx::query("DELETE FROM game_categories WHERE game_id = $1")
        .bind(game_id)
        .execute(&mut **tx)
        .await?;
    for cid in category_ids {
        sqlx::query(
            "INSERT INTO game_categories (game_id, category_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        )
        .bind(game_id)
        .bind(cid)
        .execute(&mut **tx)
        .await?;
    }

    sqlx::query("DELETE FROM game_game_modes WHERE game_id = $1")
        .bind(game_id)
        .execute(&mut **tx)
        .await?;
    for mid in mode_ids {
        sqlx::query(
            "INSERT INTO game_game_modes (game_id, game_mode_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
        )
        .bind(game_id)
        .bind(mid)
        .execute(&mut **tx)
        .await?;
    }
    Ok(())
}

pub async fn set_game_status(
    pool: &PgPool,
    actor: &AuthAdmin,
    game_id: i64,
    new_status: GameStatus,
) -> AppResult<()> {
    actor.require_platform_admin()?;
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
    sqlx::query("UPDATE games SET status = $1, updated_at = NOW() WHERE id = $2")
        .bind(new_status.as_str())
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
    pool: &PgPool,
    actor: &AuthAdmin,
    game_id: i64,
) -> AppResult<bool> {
    actor.require_platform_admin()?;
    let current: Option<bool> = sqlx::query_scalar("SELECT is_featured FROM games WHERE id = $1")
        .bind(game_id)
        .fetch_optional(pool)
        .await?;
    let current = current.ok_or(AppError::NotFound)?;
    let next = !current;
    sqlx::query("UPDATE games SET is_featured = $1, updated_at = NOW() WHERE id = $2")
        .bind(next)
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
    pool: &PgPool,
    storage: &dyn MediaStorage,
    actor: &AuthAdmin,
    game_id: i64,
) -> AppResult<()> {
    actor.require_super_admin()?;
    let detail = get_admin_game_by_id(pool, game_id).await?;

    sqlx::query("DELETE FROM games WHERE id = $1")
        .bind(game_id)
        .execute(pool)
        .await?;

    if let Some(p) = &detail.summary.ps4_cover_path {
        storage.delete(p).await;
    }
    if let Some(p) = &detail.summary.ps5_cover_path {
        storage.delete(p).await;
    }
    for m in detail.images.iter().chain(detail.videos.iter()) {
        if let Some(p) = &m.file_path {
            storage.delete(p).await;
        }
        if let Some(p) = &m.thumbnail_path {
            storage.delete(p).await;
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
    pool: &PgPool,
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
    actor.require_platform_admin()?;
    let exists: Option<i64> = sqlx::query_scalar("SELECT id FROM games WHERE id = $1")
        .bind(game_id)
        .fetch_optional(pool)
        .await?;
    if exists.is_none() {
        return Err(AppError::NotFound);
    }

    let next_order: i32 = sqlx::query_scalar(
        "SELECT COALESCE(MAX(display_order), 0) + 1 FROM media_items WHERE game_id = $1 AND media_type = $2",
    )
    .bind(game_id)
    .bind(media_type)
    .fetch_one(pool)
    .await?;

    let id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO media_items
            (game_id, media_type, source_type, file_path, thumbnail_path, title, alt_text, mime_type, file_size_bytes, display_order, created_at)
        VALUES ($1, $2, 'uploaded_file', $3, $4, $5, $6, $7, $8, $9, NOW())
        RETURNING id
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
    .fetch_one(pool)
    .await?;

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
    pool: &PgPool,
    actor: &AuthAdmin,
    game_id: i64,
    raw_url: &str,
    title: &str,
    thumbnail_path: Option<&str>,
) -> AppResult<i64> {
    actor.require_platform_admin()?;
    let exists: Option<i64> = sqlx::query_scalar("SELECT id FROM games WHERE id = $1")
        .bind(game_id)
        .fetch_optional(pool)
        .await?;
    if exists.is_none() {
        return Err(AppError::NotFound);
    }

    let embed = parse_external_video_url(raw_url)?;
    let next_order: i32 = sqlx::query_scalar(
        "SELECT COALESCE(MAX(display_order), 0) + 1 FROM media_items WHERE game_id = $1 AND media_type = 'video'",
    )
    .bind(game_id)
    .fetch_one(pool)
    .await?;

    let id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO media_items
            (game_id, media_type, source_type, external_url, embed_provider, embed_id, thumbnail_path, title, display_order, created_at)
        VALUES ($1, 'video', 'external_url', $2, $3, $4, $5, $6, $7, NOW())
        RETURNING id
        "#,
    )
    .bind(game_id)
    .bind(&embed.canonical_url)
    .bind(embed.provider)
    .bind(&embed.embed_id)
    .bind(thumbnail_path)
    .bind(title.trim())
    .bind(next_order)
    .fetch_one(pool)
    .await?;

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
    pool: &PgPool,
    actor: &AuthAdmin,
    game_id: i64,
    ordered_ids: &[i64],
) -> AppResult<()> {
    actor.require_platform_admin()?;
    let mut tx = pool.begin().await?;
    for (idx, media_id) in ordered_ids.iter().enumerate() {
        sqlx::query("UPDATE media_items SET display_order = $1 WHERE id = $2 AND game_id = $3")
            .bind((idx + 1) as i32)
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
    pool: &PgPool,
    storage: &dyn MediaStorage,
    actor: &AuthAdmin,
    media_id: i64,
) -> AppResult<()> {
    actor.require_platform_admin()?;
    let row = sqlx::query("SELECT game_id, file_path, thumbnail_path FROM media_items WHERE id = $1")
        .bind(media_id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound)?;

    let game_id: i64 = row.get("game_id");
    let file_path: Option<String> = row.get("file_path");
    let thumb_path: Option<String> = row.get("thumbnail_path");

    sqlx::query("DELETE FROM media_items WHERE id = $1")
        .bind(media_id)
        .execute(pool)
        .await?;

    if let Some(p) = file_path {
        storage.delete(&p).await;
    }
    if let Some(p) = thumb_path {
        storage.delete(&p).await;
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

pub async fn get_dashboard_stats(pool: &PgPool) -> AppResult<DashboardStats> {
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
        sqlx::query_scalar("SELECT COUNT(*) FROM categories WHERE is_active = TRUE")
            .fetch_one(pool)
            .await?;

    let top_liked = get_most_liked_games(pool, "fa", None, None, 5).await?;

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
