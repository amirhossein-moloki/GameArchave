use chrono::{DateTime, Utc};
use sqlx::{PgPool, Row};

use crate::error::AppResult;
use crate::models::AdminActivityLog;

/// Append-only audit logger. Never records passwords, raw session tokens, or sensitive credentials.
pub async fn log_action(
    pool: &PgPool,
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
    let res = sqlx::query(
        r#"
        INSERT INTO admin_activity_logs
            (administrator_id, action, entity_type, entity_id, result, summary, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, NOW())
        "#,
    )
    .bind(administrator_id)
    .bind(action)
    .bind(entity_type)
    .bind(entity_id)
    .bind(safe_result)
    .bind(summary)
    .execute(pool)
    .await;

    if let Err(e) = res {
        tracing::warn!(error = ?e, "Failed to write admin activity log");
    }
}

pub async fn list_recent_logs(
    pool: &PgPool,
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
        LIMIT $1 OFFSET $2
        "#,
    )
    .bind(limit)
    .bind(offset)
    .fetch_all(pool)
    .await?;

    let items = rows
        .into_iter()
        .map(|r| {
            let created_at: DateTime<Utc> = r.get("created_at");
            AdminActivityLog {
                id: r.get("id"),
                administrator_id: r.get("administrator_id"),
                administrator_username: r.get("administrator_username"),
                action: r.get("action"),
                entity_type: r.get("entity_type"),
                entity_id: r.get("entity_id"),
                result: r.get("result"),
                summary: r.get("summary"),
                created_at: created_at.to_rfc3339(),
            }
        })
        .collect();

    Ok((items, total))
}
