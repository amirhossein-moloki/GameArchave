use chrono::{Duration as ChronoDuration, Utc};
use sqlx::{Row, SqlitePool};

use crate::auth::{
    generate_token, hash_password, hash_token, now_sqlite, verify_password, AuthAdmin,
};
use crate::config::AppConfig;
use crate::error::{AppError, AppResult};
use crate::models::{AdminUser, RoleCode};
use crate::services::activity;

/// Seeds an initial Super Admin if no administrators exist and env vars are provided.
pub async fn ensure_initial_super_admin(pool: &SqlitePool, config: &AppConfig) -> AppResult<()> {
    let count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM administrators")
        .fetch_one(pool)
        .await?;
    if count > 0 {
        return Ok(());
    }

    if let (Some(username), Some(password)) = (
        config.initial_super_admin_user.as_deref(),
        config.initial_super_admin_password.as_deref(),
    ) {
        let username = username.trim();
        if !username.is_empty() {
            let password_hash = hash_password(password)?;
            let role_id: i64 =
                sqlx::query_scalar("SELECT id FROM roles WHERE code = 'super_admin'")
                    .fetch_one(pool)
                    .await?;
            let now = now_sqlite();
            sqlx::query(
                r#"
                INSERT INTO administrators (username, password_hash, role_id, is_active, created_at, updated_at)
                VALUES (?, ?, ?, 1, ?, ?)
                "#,
            )
            .bind(username)
            .bind(&password_hash)
            .bind(role_id)
            .bind(&now)
            .bind(&now)
            .execute(pool)
            .await?;
            tracing::info!(username = %username, "Seeded initial Super Admin");
        }
    }
    Ok(())
}

/// Authenticates an administrator and creates a hashed-token session.
pub async fn login_admin(
    pool: &SqlitePool,
    config: &AppConfig,
    username: &str,
    password: &str,
) -> AppResult<(AuthAdmin, String)> {
    let username_trimmed = username.trim();
    if username_trimmed.is_empty() || password.is_empty() {
        return Err(AppError::Unauthorized);
    }

    let row = sqlx::query(
        r#"
        SELECT a.id, a.username, a.password_hash, a.is_active, r.code AS role_code
        FROM administrators a
        JOIN roles r ON r.id = a.role_id
        WHERE a.username = ?
        "#,
    )
    .bind(username_trimmed)
    .fetch_optional(pool)
    .await?;

    let Some(row) = row else {
        activity::log_action(
            pool,
            None,
            "admin_login",
            "administrator",
            username_trimmed,
            "failure",
            "Failed login attempt (unknown user)",
        )
        .await;
        return Err(AppError::Unauthorized);
    };

    let admin_id: i64 = row.get("id");
    let is_active: i64 = row.get("is_active");
    let stored_hash: String = row.get("password_hash");

    if is_active != 1 || !verify_password(password, &stored_hash) {
        activity::log_action(
            pool,
            Some(admin_id),
            "admin_login",
            "administrator",
            &admin_id.to_string(),
            "failure",
            "Failed login attempt (invalid credentials or inactive account)",
        )
        .await;
        return Err(AppError::Unauthorized);
    }

    let role_code_str: String = row.get("role_code");
    let role = RoleCode::from_str(&role_code_str).ok_or(AppError::Unauthorized)?;

    let raw_token = generate_token();
    let token_hash = hash_token(&raw_token);
    let csrf_token = generate_token();
    let now = Utc::now().naive_utc();
    let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();
    let expires_str = (now + ChronoDuration::hours(config.admin_session_max_hours))
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();

    let res = sqlx::query(
        r#"
        INSERT INTO admin_sessions (admin_id, token_hash, csrf_token, created_at, last_active_at, expires_at)
        VALUES (?, ?, ?, ?, ?, ?)
        "#,
    )
    .bind(admin_id)
    .bind(&token_hash)
    .bind(&csrf_token)
    .bind(&now_str)
    .bind(&now_str)
    .bind(&expires_str)
    .execute(pool)
    .await?;

    let _ = sqlx::query("UPDATE administrators SET last_login_at = ? WHERE id = ?")
        .bind(&now_str)
        .bind(admin_id)
        .execute(pool)
        .await;

    activity::log_action(
        pool,
        Some(admin_id),
        "admin_login",
        "administrator",
        &admin_id.to_string(),
        "success",
        "Administrator logged in",
    )
    .await;

    Ok((
        AuthAdmin {
            admin_id,
            username: row.get("username"),
            role,
            session_id: res.last_insert_rowid(),
            csrf_token,
        },
        raw_token,
    ))
}

pub async fn logout_admin(pool: &SqlitePool, auth: &AuthAdmin) -> AppResult<()> {
    sqlx::query("DELETE FROM admin_sessions WHERE id = ?")
        .bind(auth.session_id)
        .execute(pool)
        .await?;

    activity::log_action(
        pool,
        Some(auth.admin_id),
        "admin_logout",
        "administrator",
        &auth.admin_id.to_string(),
        "success",
        "Administrator logged out",
    )
    .await;
    Ok(())
}

pub async fn list_admins(pool: &SqlitePool, actor: &AuthAdmin) -> AppResult<Vec<AdminUser>> {
    if !actor.is_super_admin() {
        return Err(AppError::Forbidden);
    }
    let rows = sqlx::query(
        r#"
        SELECT a.id, a.username, r.code AS role_code, a.is_active, a.last_login_at, a.created_at
        FROM administrators a
        JOIN roles r ON r.id = a.role_id
        ORDER BY a.id ASC
        "#,
    )
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .filter_map(|r| {
            let rc: String = r.get("role_code");
            let role = RoleCode::from_str(&rc)?;
            Some(AdminUser {
                id: r.get("id"),
                username: r.get("username"),
                role,
                is_active: r.get::<i64, _>("is_active") == 1,
                last_login_at: r.get("last_login_at"),
                created_at: r.get("created_at"),
            })
        })
        .collect())
}

pub async fn create_admin(
    pool: &SqlitePool,
    actor: &AuthAdmin,
    username: &str,
    password: &str,
    role: RoleCode,
) -> AppResult<i64> {
    if !actor.is_super_admin() {
        return Err(AppError::Forbidden);
    }

    let username = username.trim();
    if username.len() < 3 || username.len() > 50 || !username.chars().all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.') {
        return Err(AppError::Validation(
            "Username must be 3-50 ASCII alphanumeric, '.', '_', or '-' characters".to_string(),
        ));
    }

    let password_hash = hash_password(password)?;
    let role_id: i64 = sqlx::query_scalar("SELECT id FROM roles WHERE code = ?")
        .bind(role.as_str())
        .fetch_one(pool)
        .await?;

    let now = now_sqlite();
    let res = sqlx::query(
        r#"
        INSERT INTO administrators (username, password_hash, role_id, is_active, created_at, updated_at)
        VALUES (?, ?, ?, 1, ?, ?)
        "#,
    )
    .bind(username)
    .bind(&password_hash)
    .bind(role_id)
    .bind(&now)
    .bind(&now)
    .execute(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(db_err) if db_err.is_unique_violation() => {
            AppError::Conflict("Username already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    let new_id = res.last_insert_rowid();
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_admin",
        "administrator",
        &new_id.to_string(),
        "success",
        &format!("Created {} account '{}'", role.as_str(), username),
    )
    .await;

    Ok(new_id)
}

pub async fn update_admin(
    pool: &SqlitePool,
    actor: &AuthAdmin,
    target_id: i64,
    new_role: RoleCode,
    new_active: bool,
    new_password: Option<&str>,
) -> AppResult<()> {
    if !actor.is_super_admin() {
        return Err(AppError::Forbidden);
    }

    let current = sqlx::query(
        "SELECT a.is_active, r.code AS role_code FROM administrators a JOIN roles r ON r.id = a.role_id WHERE a.id = ?",
    )
    .bind(target_id)
    .fetch_optional(pool)
    .await?
    .ok_or(AppError::NotFound)?;

    let was_super_active = current.get::<String, _>("role_code") == "super_admin"
        && current.get::<i64, _>("is_active") == 1;
    let will_be_super_active = new_role == RoleCode::SuperAdmin && new_active;

    // BR-008: Safeguard last remaining active Super Admin
    if was_super_active && !will_be_super_active {
        let active_super_count: i64 = sqlx::query_scalar(
            r#"
            SELECT COUNT(*) FROM administrators a
            JOIN roles r ON r.id = a.role_id
            WHERE r.code = 'super_admin' AND a.is_active = 1
            "#,
        )
        .fetch_one(pool)
        .await?;

        if active_super_count <= 1 {
            return Err(AppError::Conflict(
                "Cannot demote or deactivate the last remaining active Super Admin".to_string(),
            ));
        }
    }

    let role_id: i64 = sqlx::query_scalar("SELECT id FROM roles WHERE code = ?")
        .bind(new_role.as_str())
        .fetch_one(pool)
        .await?;
    let now = now_sqlite();

    if let Some(pw) = new_password.filter(|p| !p.is_empty()) {
        let pw_hash = hash_password(pw)?;
        sqlx::query(
            "UPDATE administrators SET role_id = ?, is_active = ?, password_hash = ?, updated_at = ? WHERE id = ?",
        )
        .bind(role_id)
        .bind(if new_active { 1 } else { 0 })
        .bind(&pw_hash)
        .bind(&now)
        .bind(target_id)
        .execute(pool)
        .await?;
    } else {
        sqlx::query(
            "UPDATE administrators SET role_id = ?, is_active = ?, updated_at = ? WHERE id = ?",
        )
        .bind(role_id)
        .bind(if new_active { 1 } else { 0 })
        .bind(&now)
        .bind(target_id)
        .execute(pool)
        .await?;
    }

    // Invalidate target's existing sessions on role, status, or password change
    sqlx::query("DELETE FROM admin_sessions WHERE admin_id = ?")
        .bind(target_id)
        .execute(pool)
        .await?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_admin",
        "administrator",
        &target_id.to_string(),
        "success",
        &format!("Updated role={}, active={}", new_role.as_str(), new_active),
    )
    .await;

    Ok(())
}
