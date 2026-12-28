use sqlx::PgPool;

use crate::error::{AppError, AppResult};
use crate::models::GameSummary;
use crate::services::game;

#[derive(Debug, Clone, serde::Serialize)]
pub struct LikeState {
    pub game_id: i64,
    pub store_id: i64,
    pub liked: bool,
    pub like_count: i64,
}

async fn ensure_store_game_exists(pool: &PgPool, store_id: i64, game_id: i64) -> AppResult<()> {
    let exists: Option<i64> = sqlx::query_scalar(
        r#"
        SELECT g.id
        FROM games g
        JOIN store_games sg ON sg.game_id = g.id
        WHERE g.id = $1 AND g.status = 'published'
          AND sg.store_id = $2 AND sg.is_available = TRUE
        "#,
    )
    .bind(game_id)
    .bind(store_id)
    .fetch_optional(pool)
    .await?;

    if exists.is_none() {
        return Err(AppError::NotFound);
    }
    Ok(())
}

async fn count_likes(pool: &PgPool, store_id: i64, game_id: i64) -> AppResult<i64> {
    let count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM game_likes WHERE store_id = $1 AND game_id = $2",
    )
    .bind(store_id)
    .bind(game_id)
    .fetch_one(pool)
    .await?;
    Ok(count)
}

pub async fn like_game(
    pool: &PgPool,
    guest_session_id: i64,
    store_id: i64,
    game_id: i64,
) -> AppResult<LikeState> {
    ensure_store_game_exists(pool, store_id, game_id).await?;
    sqlx::query(
        r#"
        INSERT INTO game_likes (guest_session_id, store_id, game_id, created_at)
        VALUES ($1, $2, $3, NOW())
        ON CONFLICT (guest_session_id, store_id, game_id) DO NOTHING
        "#,
    )
    .bind(guest_session_id)
    .bind(store_id)
    .bind(game_id)
    .execute(pool)
    .await?;

    let like_count = count_likes(pool, store_id, game_id).await?;
    Ok(LikeState {
        game_id,
        store_id,
        liked: true,
        like_count,
    })
}

pub async fn unlike_game(
    pool: &PgPool,
    guest_session_id: i64,
    store_id: i64,
    game_id: i64,
) -> AppResult<LikeState> {
    ensure_store_game_exists(pool, store_id, game_id).await?;
    sqlx::query(
        "DELETE FROM game_likes WHERE guest_session_id = $1 AND store_id = $2 AND game_id = $3",
    )
    .bind(guest_session_id)
    .bind(store_id)
    .bind(game_id)
    .execute(pool)
    .await?;

    let like_count = count_likes(pool, store_id, game_id).await?;
    Ok(LikeState {
        game_id,
        store_id,
        liked: false,
        like_count,
    })
}

pub async fn list_favorites(
    pool: &PgPool,
    guest_session_id: i64,
    store_id: i64,
    lang: &str,
) -> AppResult<Vec<GameSummary>> {
    game::list_liked_games_for_session(pool, guest_session_id, store_id, lang).await
}
