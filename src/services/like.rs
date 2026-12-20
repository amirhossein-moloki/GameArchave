use sqlx::SqlitePool;

use crate::auth::now_sqlite;
use crate::error::{AppError, AppResult};
use crate::models::GameSummary;
use crate::services::game;

#[derive(Debug, Clone, serde::Serialize)]
pub struct LikeState {
    pub game_id: i64,
    pub liked: bool,
    pub like_count: i64,
}

async fn ensure_published_game_exists(pool: &SqlitePool, game_id: i64) -> AppResult<()> {
    let exists: Option<i64> =
        sqlx::query_scalar("SELECT id FROM games WHERE id = ? AND status = 'published'")
            .bind(game_id)
            .fetch_optional(pool)
            .await?;
    if exists.is_none() {
        return Err(AppError::NotFound);
    }
    Ok(())
}

async fn count_likes(pool: &SqlitePool, game_id: i64) -> AppResult<i64> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM game_likes WHERE game_id = ?")
        .bind(game_id)
        .fetch_one(pool)
        .await?;
    Ok(count)
}

pub async fn like_game(
    pool: &SqlitePool,
    guest_session_id: i64,
    game_id: i64,
) -> AppResult<LikeState> {
    ensure_published_game_exists(pool, game_id).await?;
    let now = now_sqlite();
    sqlx::query(
        "INSERT OR IGNORE INTO game_likes (guest_session_id, game_id, created_at) VALUES (?, ?, ?)",
    )
    .bind(guest_session_id)
    .bind(game_id)
    .bind(&now)
    .execute(pool)
    .await?;

    let like_count = count_likes(pool, game_id).await?;
    Ok(LikeState {
        game_id,
        liked: true,
        like_count,
    })
}

pub async fn unlike_game(
    pool: &SqlitePool,
    guest_session_id: i64,
    game_id: i64,
) -> AppResult<LikeState> {
    ensure_published_game_exists(pool, game_id).await?;
    sqlx::query("DELETE FROM game_likes WHERE guest_session_id = ? AND game_id = ?")
        .bind(guest_session_id)
        .bind(game_id)
        .execute(pool)
        .await?;

    let like_count = count_likes(pool, game_id).await?;
    Ok(LikeState {
        game_id,
        liked: false,
        like_count,
    })
}

pub async fn list_favorites(
    pool: &SqlitePool,
    guest_session_id: i64,
    lang: &str,
) -> AppResult<Vec<GameSummary>> {
    game::list_liked_games_for_session(pool, guest_session_id, lang).await
}
