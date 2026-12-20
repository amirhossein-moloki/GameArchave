use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};

use rand_core::{OsRng, RngCore};
use argon2::password_hash::SaltString;
use argon2::{Argon2, PasswordHash, PasswordHasher, PasswordVerifier};
use axum_extra::extract::cookie::{Cookie, SameSite};
use chrono::{Duration as ChronoDuration, NaiveDateTime, Utc};
use sha2::{Digest, Sha256};
use sqlx::{Row, SqlitePool};
use tokio::sync::Mutex;

use crate::config::AppConfig;
use crate::error::{AppError, AppResult};
use crate::models::RoleCode;

pub const ADMIN_COOKIE_NAME: &str = "phonepro_admin";
pub const GUEST_COOKIE_NAME: &str = "phonepro_guest";
pub const CSRF_COOKIE_NAME: &str = "phonepro_csrf";

/// Generates a 256-bit cryptographically random hex token.
pub fn generate_token() -> String {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    hex::encode(bytes)
}

/// Computes the SHA-256 hex digest of a raw token for database storage.
pub fn hash_token(raw_token: &str) -> String {
    let mut hasher = Sha256::new();
    hasher.update(raw_token.as_bytes());
    hex::encode(hasher.finalize())
}

/// Constant-time string equality check to prevent timing attacks on CSRF tokens.
pub fn constant_time_eq(a: &str, b: &str) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.bytes().zip(b.bytes()) {
        diff |= x ^ y;
    }
    diff == 0
}

pub fn validate_password_strength(password: &str) -> AppResult<()> {
    if password.len() < 10 {
        return Err(AppError::Validation(
            "Password must be at least 10 characters long".to_string(),
        ));
    }
    if password.len() > 128 {
        return Err(AppError::Validation(
            "Password must be at most 128 characters long".to_string(),
        ));
    }
    Ok(())
}

pub fn hash_password(password: &str) -> AppResult<String> {
    validate_password_strength(password)?;
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(password.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| AppError::Internal(format!("Password hashing failed: {e}")))
}

pub fn verify_password(password: &str, stored_hash: &str) -> bool {
    let Ok(parsed) = PasswordHash::new(stored_hash) else {
        return false;
    };
    Argon2::default()
        .verify_password(password.as_bytes(), &parsed)
        .is_ok()
}

pub fn build_auth_cookie(name: &'static str, value: String, max_age_secs: i64, secure: bool) -> Cookie<'static> {
    Cookie::build((name, value))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(secure)
        .max_age(time::Duration::seconds(max_age_secs))
        .build()
}

pub fn build_csrf_cookie(value: String, secure: bool) -> Cookie<'static> {
    Cookie::build((CSRF_COOKIE_NAME, value))
        .path("/")
        .http_only(false)
        .same_site(SameSite::Lax)
        .secure(secure)
        .max_age(time::Duration::days(90))
        .build()
}

pub fn clear_cookie(name: &'static str, secure: bool) -> Cookie<'static> {
    Cookie::build((name, ""))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(secure)
        .max_age(time::Duration::seconds(0))
        .build()
}

/// Authenticated admin context resolved from `admin_sessions`.
#[derive(Debug, Clone)]
pub struct AuthAdmin {
    pub admin_id: i64,
    pub username: String,
    pub role: RoleCode,
    pub session_id: i64,
    pub csrf_token: String,
}

impl AuthAdmin {
    pub fn is_super_admin(&self) -> bool {
        self.role == RoleCode::SuperAdmin
    }

    pub fn verify_csrf(&self, provided: &str) -> AppResult<()> {
        if provided.is_empty() || !constant_time_eq(&self.csrf_token, provided) {
            return Err(AppError::Forbidden);
        }
        Ok(())
    }
}

pub fn now_sqlite() -> String {
    Utc::now().format("%Y-%m-%d %H:%M:%S").to_string()
}

pub fn parse_sqlite_dt(s: &str) -> Option<NaiveDateTime> {
    NaiveDateTime::parse_from_str(s, "%Y-%m-%d %H:%M:%S").ok()
}

/// Resolves an active admin session from a raw cookie token (stored hashed in SQLite).
pub async fn resolve_admin_session(
    pool: &SqlitePool,
    raw_token: &str,
    config: &AppConfig,
) -> Option<AuthAdmin> {
    if raw_token.is_empty() {
        return None;
    }
    let token_hash = hash_token(raw_token);
    let now = Utc::now().naive_utc();
    let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();

    let row = sqlx::query(
        r#"
        SELECT s.id AS session_id, s.csrf_token, s.last_active_at, s.expires_at,
               a.id AS admin_id, a.username, a.is_active, r.code AS role_code
        FROM admin_sessions s
        JOIN administrators a ON a.id = s.admin_id
        JOIN roles r ON r.id = a.role_id
        WHERE s.token_hash = ? AND s.expires_at > ?
        "#,
    )
    .bind(&token_hash)
    .bind(&now_str)
    .fetch_optional(pool)
    .await
    .ok()??;

    let is_active: i64 = row.get("is_active");
    if is_active != 1 {
        return None;
    }

    let last_active_str: String = row.get("last_active_at");
    if let Some(last_active) = parse_sqlite_dt(&last_active_str) {
        if now - last_active > ChronoDuration::hours(config.admin_session_idle_hours) {
            let sid: i64 = row.get("session_id");
            let _ = sqlx::query("DELETE FROM admin_sessions WHERE id = ?")
                .bind(sid)
                .execute(pool)
                .await;
            return None;
        }
        // Throttle idle touch updates to at most once every 5 minutes
        if now - last_active > ChronoDuration::minutes(5) {
            let sid: i64 = row.get("session_id");
            let _ = sqlx::query("UPDATE admin_sessions SET last_active_at = ? WHERE id = ?")
                .bind(&now_str)
                .bind(sid)
                .execute(pool)
                .await;
        }
    }

    let role_code: String = row.get("role_code");
    let role = RoleCode::from_str(&role_code)?;

    Some(AuthAdmin {
        admin_id: row.get("admin_id"),
        username: row.get("username"),
        role,
        session_id: row.get("session_id"),
        csrf_token: row.get("csrf_token"),
    })
}

/// Resolves an existing guest session by raw token (hashed lookup), optionally renewing 90-day sliding TTL.
pub async fn resolve_guest_session(
    pool: &SqlitePool,
    raw_token: &str,
    config: &AppConfig,
    valid_activity: bool,
    force_renew: bool,
) -> Option<i64> {
    if raw_token.is_empty() {
        return None;
    }
    let token_hash = hash_token(raw_token);
    let now = Utc::now().naive_utc();
    let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();

    let row = sqlx::query(
        "SELECT id, last_active_at FROM guest_sessions WHERE token_hash = ? AND expires_at > ?",
    )
    .bind(&token_hash)
    .bind(&now_str)
    .fetch_optional(pool)
    .await
    .ok()??;

    let session_id: i64 = row.get("id");
    if valid_activity {
        let last_active_str: String = row.get("last_active_at");
        let should_renew = force_renew
            || parse_sqlite_dt(&last_active_str)
                .map(|dt| now - dt >= ChronoDuration::hours(config.guest_renew_threshold_hours))
                .unwrap_or(true);

        if should_renew {
            let new_expires = (now + ChronoDuration::days(config.guest_session_days))
                .format("%Y-%m-%d %H:%M:%S")
                .to_string();
            let _ = sqlx::query(
                "UPDATE guest_sessions SET last_active_at = ?, expires_at = ? WHERE id = ?",
            )
            .bind(&now_str)
            .bind(&new_expires)
            .bind(session_id)
            .execute(pool)
            .await;
        }
    }

    Some(session_id)
}

/// Creates a new anonymous guest session, returning `(session_id, raw_token)`.
pub async fn create_guest_session(
    pool: &SqlitePool,
    config: &AppConfig,
) -> AppResult<(i64, String)> {
    let raw_token = generate_token();
    let token_hash = hash_token(&raw_token);
    let now = Utc::now().naive_utc();
    let now_str = now.format("%Y-%m-%d %H:%M:%S").to_string();
    let expires_str = (now + ChronoDuration::days(config.guest_session_days))
        .format("%Y-%m-%d %H:%M:%S")
        .to_string();

    let res = sqlx::query(
        "INSERT INTO guest_sessions (token_hash, created_at, last_active_at, expires_at) VALUES (?, ?, ?, ?)",
    )
    .bind(&token_hash)
    .bind(&now_str)
    .bind(&now_str)
    .bind(&expires_str)
    .execute(pool)
    .await?;

    Ok((res.last_insert_rowid(), raw_token))
}

/// Checks if a User-Agent looks like an automated crawler/bot so it won't renew guest sessions.
pub fn is_automated_user_agent(ua: Option<&str>) -> bool {
    let Some(ua) = ua else {
        return false;
    };
    let lower = ua.to_lowercase();
    ["bot", "crawler", "spider", "curl/", "wget/", "python-requests"]
        .iter()
        .any(|pat| lower.contains(pat))
}

/// Bounded in-memory fixed-window rate limiter for login and public mutations.
#[derive(Clone)]
pub struct RateLimiter {
    buckets: Arc<Mutex<HashMap<String, (u32, Instant)>>>,
    max_keys: usize,
}

impl RateLimiter {
    pub fn new(max_keys: usize) -> Self {
        Self {
            buckets: Arc::new(Mutex::new(HashMap::new())),
            max_keys: max_keys.max(64),
        }
    }

    pub async fn check_and_increment(
        &self,
        key: &str,
        max_attempts: u32,
        window: Duration,
    ) -> Result<(), AppError> {
        let now = Instant::now();
        let mut map = self.buckets.lock().await;

        if map.len() >= self.max_keys {
            map.retain(|_, (_, exp)| *exp > now);
            if map.len() >= self.max_keys {
                map.clear();
            }
        }

        let entry = map
            .entry(key.to_string())
            .or_insert((0, now + window));
        if entry.1 <= now {
            *entry = (1, now + window);
            return Ok(());
        }
        if entry.0 >= max_attempts {
            return Err(AppError::RateLimited);
        }
        entry.0 += 1;
        Ok(())
    }
}
