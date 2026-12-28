use chrono::{DateTime, Duration as ChronoDuration, Utc};
use sqlx::{PgPool, Row};

use crate::auth::{generate_token, hash_password, hash_token, verify_password, AuthAdmin};
use crate::config::AppConfig;
use crate::error::{AppError, AppResult};
use crate::models::{AdminUser, RoleCode};
use crate::services::activity;

/// Seeds an initial Super Admin if no administrators exist and env vars are provided.
pub async fn ensure_initial_super_admin(pool: &PgPool, config: &AppConfig) -> AppResult<()> {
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
            let email = config
                .initial_super_admin_email
                .as_deref()
                .map(|e| e.trim().to_ascii_lowercase())
                .filter(|e| !e.is_empty());

            sqlx::query(
                r#"
                INSERT INTO administrators (username, email, password_hash, role_id, is_active, created_at, updated_at)
                VALUES ($1, $2, $3, $4, TRUE, NOW(), NOW())
                "#,
            )
            .bind(username)
            .bind(email)
            .bind(&password_hash)
            .bind(role_id)
            .execute(pool)
            .await?;
            tracing::info!(username = %username, "Seeded initial Super Admin");
        }
    }
    Ok(())
}

/// Authenticates a Platform Admin (`username`) or Store Owner (`email` or `username`)
/// and creates a hashed-token session.
pub async fn login_admin(
    pool: &PgPool,
    config: &AppConfig,
    identifier: &str,
    password: &str,
) -> AppResult<(AuthAdmin, String)> {
    let ident = identifier.trim();
    if ident.is_empty() || password.is_empty() {
        return Err(AppError::Unauthorized);
    }
    let ident_lower = ident.to_ascii_lowercase();

    let row = sqlx::query(
        r#"
        SELECT a.id, a.username, a.email, a.password_hash, a.store_id, a.is_active, r.code AS role_code
        FROM administrators a
        JOIN roles r ON r.id = a.role_id
        WHERE a.username = $1 OR LOWER(a.email) = $2
        LIMIT 1
        "#,
    )
    .bind(ident)
    .bind(&ident_lower)
    .fetch_optional(pool)
    .await?;

    let Some(row) = row else {
        activity::log_action(
            pool,
            None,
            "admin_login",
            "administrator",
            ident,
            "failure",
            "Failed login attempt (unknown user)",
        )
        .await;
        return Err(AppError::Unauthorized);
    };

    let admin_id: i64 = row.get("id");
    let is_active: bool = row.get("is_active");
    let stored_hash: String = row.get("password_hash");

    if !is_active || !verify_password(password, &stored_hash) {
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
    let store_id: Option<i64> = row.get("store_id");

    // Store owners must be bound to a store
    if role == RoleCode::StoreOwner && store_id.is_none() {
        return Err(AppError::Forbidden);
    }

    let raw_token = generate_token();
    let token_hash = hash_token(&raw_token);
    let csrf_token = generate_token();
    let now = Utc::now();
    let expires = now + ChronoDuration::hours(config.admin_session_max_hours);

    let session_id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO admin_sessions (admin_id, token_hash, csrf_token, created_at, last_active_at, expires_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
        "#,
    )
    .bind(admin_id)
    .bind(&token_hash)
    .bind(&csrf_token)
    .bind(now)
    .bind(now)
    .bind(expires)
    .fetch_one(pool)
    .await?;

    let _ = sqlx::query("UPDATE administrators SET last_login_at = $1 WHERE id = $2")
        .bind(now)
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
        "User logged in",
    )
    .await;

    Ok((
        AuthAdmin {
            admin_id,
            username: row.get("username"),
            email: row.get("email"),
            role,
            store_id,
            session_id,
            csrf_token,
        },
        raw_token,
    ))
}

pub async fn logout_admin(pool: &PgPool, auth: &AuthAdmin) -> AppResult<()> {
    sqlx::query("DELETE FROM admin_sessions WHERE id = $1")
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
        "User logged out",
    )
    .await;
    Ok(())
}

pub async fn list_admins(pool: &PgPool, actor: &AuthAdmin) -> AppResult<Vec<AdminUser>> {
    actor.require_super_admin()?;
    let rows = sqlx::query(
        r#"
        SELECT a.id, a.username, a.email, r.code AS role_code, a.store_id, a.is_active, a.last_login_at, a.created_at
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
            let last_login: Option<DateTime<Utc>> = r.get("last_login_at");
            let created_at: DateTime<Utc> = r.get("created_at");
            Some(AdminUser {
                id: r.get("id"),
                username: r.get("username"),
                email: r.get("email"),
                role,
                store_id: r.get("store_id"),
                is_active: r.get("is_active"),
                last_login_at: last_login.map(|d| d.to_rfc3339()),
                created_at: created_at.to_rfc3339(),
            })
        })
        .collect())
}

pub async fn create_admin(
    pool: &PgPool,
    actor: &AuthAdmin,
    username: &str,
    email: Option<&str>,
    password: &str,
    role: RoleCode,
    store_id: Option<i64>,
) -> AppResult<i64> {
    actor.require_super_admin()?;

    let username = username.trim();
    if username.len() < 3
        || username.len() > 50
        || !username
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.')
    {
        return Err(AppError::Validation(
            "Username must be 3-50 ASCII alphanumeric, '.', '_', or '-' characters".to_string(),
        ));
    }

    if role == RoleCode::StoreOwner && store_id.is_none() {
        return Err(AppError::Validation(
            "store_id is required for store_owner accounts".to_string(),
        ));
    }
    if role != RoleCode::StoreOwner && store_id.is_some() {
        return Err(AppError::Validation(
            "Platform admin accounts cannot have a store_id".to_string(),
        ));
    }

    let email_norm = email
        .map(|e| e.trim().to_ascii_lowercase())
        .filter(|e| !e.is_empty());

    let password_hash = hash_password(password)?;
    let role_id: i64 = sqlx::query_scalar("SELECT id FROM roles WHERE code = $1")
        .bind(role.as_str())
        .fetch_one(pool)
        .await?;

    let new_id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO administrators (username, email, password_hash, role_id, store_id, is_active, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, TRUE, NOW(), NOW())
        RETURNING id
        "#,
    )
    .bind(username)
    .bind(email_norm)
    .bind(&password_hash)
    .bind(role_id)
    .bind(store_id)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(db_err) if db_err.is_unique_violation() => {
            AppError::Conflict("Username or email already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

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
    pool: &PgPool,
    actor: &AuthAdmin,
    target_id: i64,
    new_role: RoleCode,
    new_active: bool,
    new_password: Option<&str>,
) -> AppResult<()> {
    actor.require_super_admin()?;

    let current = sqlx::query(
        "SELECT a.is_active, a.store_id, r.code AS role_code FROM administrators a JOIN roles r ON r.id = a.role_id WHERE a.id = $1",
    )
    .bind(target_id)
    .fetch_optional(pool)
    .await?
    .ok_or(AppError::NotFound)?;

    let was_super_active = current.get::<String, _>("role_code") == "super_admin"
        && current.get::<bool, _>("is_active");
    let will_be_super_active = new_role == RoleCode::SuperAdmin && new_active;

    // Safeguard last remaining active Super Admin
    if was_super_active && !will_be_super_active {
        let active_super_count: i64 = sqlx::query_scalar(
            r#"
            SELECT COUNT(*) FROM administrators a
            JOIN roles r ON r.id = a.role_id
            WHERE r.code = 'super_admin' AND a.is_active = TRUE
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

    let role_id: i64 = sqlx::query_scalar("SELECT id FROM roles WHERE code = $1")
        .bind(new_role.as_str())
        .fetch_one(pool)
        .await?;

    if let Some(pw) = new_password.filter(|p| !p.is_empty()) {
        let pw_hash = hash_password(pw)?;
        sqlx::query(
            "UPDATE administrators SET role_id = $1, is_active = $2, password_hash = $3, updated_at = NOW() WHERE id = $4",
        )
        .bind(role_id)
        .bind(new_active)
        .bind(&pw_hash)
        .bind(target_id)
        .execute(pool)
        .await?;
    } else {
        sqlx::query(
            "UPDATE administrators SET role_id = $1, is_active = $2, updated_at = NOW() WHERE id = $3",
        )
        .bind(role_id)
        .bind(new_active)
        .bind(target_id)
        .execute(pool)
        .await?;
    }

    // Invalidate target's existing sessions on role, status, or password change
    sqlx::query("DELETE FROM admin_sessions WHERE admin_id = $1")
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
