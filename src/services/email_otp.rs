use std::future::Future;
use std::pin::Pin;
use std::sync::Arc;

use chrono::{Duration as ChronoDuration, Utc};
use hmac::{Hmac, Mac};
use lettre::message::header::ContentType;
use lettre::transport::smtp::authentication::Credentials;
use lettre::{AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor};
use rand_core::{OsRng, RngCore};
use sha2::Sha256;
use sqlx::{PgPool, Row};
use tokio::sync::Mutex;

use crate::auth::{hash_password, verify_password};
use crate::config::AppConfig;
use crate::error::{AppError, AppResult};

type HmacSha256 = Hmac<Sha256>;
pub type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;

#[derive(Debug, Clone)]
pub struct SentEmail {
    pub to: String,
    pub subject: String,
    pub body: String,
}

pub trait EmailSender: Send + Sync {
    fn send_email<'a>(
        &'a self,
        to: &'a str,
        subject: &'a str,
        body: &'a str,
    ) -> BoxFuture<'a, AppResult<()>>;
}

/// In-memory email sink for tests and local development when `SMTP_HOST` is empty.
#[derive(Debug, Default, Clone)]
pub struct InMemoryEmailSender {
    pub outbox: Arc<Mutex<Vec<SentEmail>>>,
}

impl InMemoryEmailSender {
    pub fn new() -> Self {
        Self::default()
    }

    pub async fn sent_emails(&self) -> Vec<SentEmail> {
        self.outbox.lock().await.clone()
    }
}

impl EmailSender for InMemoryEmailSender {
    fn send_email<'a>(
        &'a self,
        to: &'a str,
        subject: &'a str,
        body: &'a str,
    ) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move {
            self.outbox.lock().await.push(SentEmail {
                to: to.to_string(),
                subject: subject.to_string(),
                body: body.to_string(),
            });
            tracing::info!(to = to, subject = subject, "Captured email in in-memory SMTP sink");
            Ok(())
        })
    }
}

/// Production SMTP email sender powered by `lettre` with `tokio1-rustls-tls`.
#[derive(Clone)]
pub struct LettreEmailSender {
    host: String,
    port: u16,
    username: String,
    password: String,
    from_email: String,
}

impl LettreEmailSender {
    pub fn from_config(config: &AppConfig) -> Self {
        Self {
            host: config.smtp_host.clone(),
            port: config.smtp_port,
            username: config.smtp_username.clone(),
            password: config.smtp_password.clone(),
            from_email: config.smtp_from_email.clone(),
        }
    }
}

impl EmailSender for LettreEmailSender {
    fn send_email<'a>(
        &'a self,
        to: &'a str,
        subject: &'a str,
        body: &'a str,
    ) -> BoxFuture<'a, AppResult<()>> {
        Box::pin(async move {
            let email = Message::builder()
                .from(
                    self.from_email
                        .parse()
                        .map_err(|e| AppError::Internal(format!("Invalid SMTP from address: {e}")))?,
                )
                .to(to
                    .parse()
                    .map_err(|e| AppError::Validation(format!("Invalid recipient email: {e}")))?)
                .subject(subject)
                .header(ContentType::TEXT_PLAIN)
                .body(body.to_string())
                .map_err(|e| AppError::Internal(format!("Failed to build email: {e}")))?;

            let mut builder = AsyncSmtpTransport::<Tokio1Executor>::relay(&self.host)
                .map_err(|e| AppError::Internal(format!("SMTP relay config error: {e}")))?
                .port(self.port);

            if !self.username.is_empty() {
                builder = builder.credentials(Credentials::new(
                    self.username.clone(),
                    self.password.clone(),
                ));
            }

            let mailer = builder.build();
            mailer
                .send(email)
                .await
                .map_err(|e| AppError::Internal(format!("Failed to send email via SMTP: {e}")))?;

            Ok(())
        })
    }
}

pub fn build_email_sender(config: &AppConfig) -> Arc<dyn EmailSender> {
    if config.smtp_host.trim().is_empty() {
        Arc::new(InMemoryEmailSender::new())
    } else {
        Arc::new(LettreEmailSender::from_config(config))
    }
}

/// Generates a 6-digit CSPRNG OTP (`000000`..`999999`).
pub fn generate_otp_6_digits() -> String {
    let mut buf = [0u8; 4];
    OsRng.fill_bytes(&mut buf);
    let val = u32::from_be_bytes(buf) % 1_000_000;
    format!("{:06}", val)
}

/// Computes `HMAC-SHA256(secret, otp + ":" + normalized_email)` as lowercase hex.
pub fn compute_otp_hmac(secret: &str, otp: &str, normalized_email: &str) -> AppResult<String> {
    let mut mac = HmacSha256::new_from_slice(secret.as_bytes())
        .map_err(|e| AppError::Internal(format!("HMAC init error: {e}")))?;
    let payload = format!("{otp}:{normalized_email}");
    mac.update(payload.as_bytes());
    Ok(hex::encode(mac.finalize().into_bytes()))
}

/// Verifies `HMAC-SHA256(secret, otp + ":" + normalized_email)` in constant time.
pub fn verify_otp_hmac(secret: &str, otp: &str, normalized_email: &str, stored_hex: &str) -> bool {
    let Ok(expected_bytes) = hex::decode(stored_hex) else {
        return false;
    };
    let Ok(mut mac) = HmacSha256::new_from_slice(secret.as_bytes()) else {
        return false;
    };
    let payload = format!("{otp}:{normalized_email}");
    mac.update(payload.as_bytes());
    mac.verify_slice(&expected_bytes).is_ok()
}

pub async fn change_own_password(
    pool: &PgPool,
    admin_id: i64,
    current_session_id: i64,
    current_password: &str,
    new_password: &str,
) -> AppResult<()> {
    let row = sqlx::query("SELECT password_hash FROM administrators WHERE id = $1 AND is_active = TRUE")
        .bind(admin_id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::Unauthorized)?;

    let stored_hash: String = row.get("password_hash");
    if !verify_password(current_password, &stored_hash) {
        return Err(AppError::Validation("Current password is incorrect".to_string()));
    }

    let new_hash = hash_password(new_password)?;
    let mut tx = pool.begin().await?;

    sqlx::query("UPDATE administrators SET password_hash = $1, updated_at = NOW() WHERE id = $2")
        .bind(&new_hash)
        .bind(admin_id)
        .execute(&mut *tx)
        .await?;

    sqlx::query("DELETE FROM admin_sessions WHERE admin_id = $1 AND id != $2")
        .bind(admin_id)
        .bind(current_session_id)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;
    Ok(())
}

/// Requests a 6-digit password reset OTP. Always returns `Ok(())` when email format is valid
/// to prevent account enumeration.
pub async fn request_password_reset_otp(
    pool: &PgPool,
    config: &AppConfig,
    email_sender: &dyn EmailSender,
    raw_email: &str,
) -> AppResult<Option<String>> {
    let email = raw_email.trim().to_ascii_lowercase();
    if email.is_empty() || !email.contains('@') {
        return Err(AppError::Validation("Valid email address is required".to_string()));
    }

    let admin_row = sqlx::query(
        "SELECT id, username FROM administrators WHERE LOWER(email) = $1 AND is_active = TRUE",
    )
    .bind(&email)
    .fetch_optional(pool)
    .await?;

    let Some(admin_row) = admin_row else {
        return Ok(None);
    };
    let admin_id: i64 = admin_row.get("id");

    // Per-email 60-second cooldown
    let recent_count: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM password_reset_otps WHERE administrator_id = $1 AND created_at > $2",
    )
    .bind(admin_id)
    .bind(Utc::now() - ChronoDuration::seconds(60))
    .fetch_one(pool)
    .await?;

    if recent_count > 0 {
        return Ok(None);
    }

    let otp = generate_otp_6_digits();
    let otp_hmac = compute_otp_hmac(&config.otp_hmac_secret, &otp, &email)?;
    let expires_at = Utc::now() + ChronoDuration::minutes(10);

    sqlx::query(
        r#"
        INSERT INTO password_reset_otps (administrator_id, email, otp_hmac, attempts, expires_at, created_at)
        VALUES ($1, $2, $3, 0, $4, NOW())
        "#,
    )
    .bind(admin_id)
    .bind(&email)
    .bind(&otp_hmac)
    .bind(expires_at)
    .execute(pool)
    .await?;

    let subject = "PhonePro Password Reset Code";
    let body = format!(
        "Your PhonePro password reset code is: {otp}\n\nThis code expires in 10 minutes. If you did not request this, ignore this email."
    );
    email_sender.send_email(&email, subject, &body).await?;

    Ok(Some(otp))
}

/// Verifies a 6-digit OTP (max 5 attempts, 10-min TTL, single-use) and resets the user's password,
/// invalidating all active sessions.
pub async fn verify_and_reset_password(
    pool: &PgPool,
    config: &AppConfig,
    raw_email: &str,
    otp: &str,
    new_password: &str,
) -> AppResult<()> {
    let email = raw_email.trim().to_ascii_lowercase();
    let otp_clean = otp.trim();
    if email.is_empty() || otp_clean.len() != 6 || !otp_clean.chars().all(|c| c.is_ascii_digit()) {
        return Err(AppError::Validation("Invalid email or 6-digit OTP".to_string()));
    }

    let new_hash = hash_password(new_password)?;

    let row = sqlx::query(
        r#"
        SELECT id, administrator_id, otp_hmac, attempts
        FROM password_reset_otps
        WHERE LOWER(email) = $1 AND used_at IS NULL AND expires_at > NOW()
        ORDER BY created_at DESC
        LIMIT 1
        "#,
    )
    .bind(&email)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::Validation("Invalid or expired OTP".to_string()))?;

    let otp_id: i64 = row.get("id");
    let admin_id: i64 = row.get("administrator_id");
    let stored_hmac: String = row.get("otp_hmac");
    let attempts: i32 = row.get("attempts");

    if attempts >= 5 {
        return Err(AppError::Validation(
            "Maximum OTP verification attempts exceeded. Please request a new code.".to_string(),
        ));
    }

    if !verify_otp_hmac(&config.otp_hmac_secret, otp_clean, &email, &stored_hmac) {
        sqlx::query("UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = $1")
            .bind(otp_id)
            .execute(pool)
            .await?;
        return Err(AppError::Validation("Invalid or expired OTP".to_string()));
    }

    let mut tx = pool.begin().await?;

    let marked = sqlx::query(
        "UPDATE password_reset_otps SET used_at = NOW() WHERE id = $1 AND used_at IS NULL",
    )
    .bind(otp_id)
    .execute(&mut *tx)
    .await?;

    if marked.rows_affected() == 0 {
        return Err(AppError::Validation("Invalid or expired OTP".to_string()));
    }

    sqlx::query("UPDATE administrators SET password_hash = $1, updated_at = NOW() WHERE id = $2")
        .bind(&new_hash)
        .bind(admin_id)
        .execute(&mut *tx)
        .await?;

    sqlx::query("DELETE FROM admin_sessions WHERE admin_id = $1")
        .bind(admin_id)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;
    Ok(())
}
