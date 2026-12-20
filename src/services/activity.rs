use sqlx::{Row, SqlitePool};

use crate::auth::now_sqlite;
use crate::error::AppResult;
use crate::models::AdminActivityLog;

/// Append-only audit logger. Never records passwords, raw session tokens, or sensitive credentials.
pub async fn log_action(
    pool: &SqlitePool,
    administrator_id: Option<i64>,
    action: &str,
    entity_type: &str,
    entity_id: &str,
    result: &str,
    summary: &str,
) {
    let safe_result = if result == "failure" {
        "failure"
    } else {
        "success"
    };
    let now = now_sqlite();
    let res = sqlx::query(
        r#"
        INSERT INTO admin_activity_logs
            (administrator_id, action, entity_type, entity_id, result, summary, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(administrator_id)
    .bind(action)
    .bind(entity_type)
    .bind(entity_id)
    .bind(safe_result)
    .bind(summary)
    .bind(&now)
    .execute(pool)
    .await;

    if let Err(e) = res {
        tracing::warn!(error = ?e, "Failed to write admin activity log");
    }
}

pub async fn list_recent_logs(
    pool: &SqlitePool,
    limit: i64,
    offset: i64,
) -> AppResult<(Vec<AdminActivityLog>, i64)> {
    let total: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM admin_activity_logs")
        .fetch_one(pool)
        .await?;

    let rows = sqlx::query(
        r#"
        SELECT l.id, l.administrator_id, a.username AS administrator_username,
               l.action, l.entity_type, l.entity_id, l.result, l.summary, l.created_at
        FROM admin_activity_logs l
        LEFT JOIN administrators a ON a.id = l.administrator_id
        ORDER BY l.id DESC
        LIMIT ? OFFSET ?
        "#,
    )
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let items = rows
        .into_iter()
        .map(|r| AdminActivityLog {
            id: r.get("id"),
            administrator_id: r.get("administrator_id"),
            administrator_username: r.get("administrator_username"),
            action: r.get("action"),
            entity_type: r.get("entity_type"),
            entity_id: r.get("entity_id"),
            result: r.get("result"),
            summary: r.get("summary"),
            created_at: r.get("created_at"),
        })
        .collect();

    Ok((items, total))
}
