-- 0005_email_login_otps.sql
-- Passwordless email OTP login & signup table (works before an administrator row exists)

CREATE TABLE IF NOT EXISTS email_login_otps (
    id BIGSERIAL PRIMARY KEY,
    email TEXT NOT NULL,
    otp_hmac TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_login_otps_email ON email_login_otps(email, created_at DESC);
