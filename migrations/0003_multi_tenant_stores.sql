-- 0003_multi_tenant_stores.sql
-- Multi-tenant gaming stores, subscription plans, billing, customizations, design requests, store requests, HMAC-OTPs, and store-scoped likes

INSERT INTO roles (code, name) VALUES
    ('store_owner', 'Store Owner')
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS subscription_plans (
    id BIGSERIAL PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name_fa TEXT NOT NULL,
    name_en TEXT NOT NULL,
    duration_days INTEGER NOT NULL CHECK (duration_days > 0),
    price_toman BIGINT NOT NULL CHECK (price_toman >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    customization_tier TEXT NOT NULL DEFAULT 'basic' CHECK (customization_tier IN ('basic', 'pro', 'enterprise')),
    allow_theme_colors BOOLEAN NOT NULL DEFAULT FALSE,
    allow_custom_banner BOOLEAN NOT NULL DEFAULT FALSE,
    allow_section_layout BOOLEAN NOT NULL DEFAULT FALSE,
    allow_custom_design_request BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO subscription_plans (
    code, name_fa, name_en, duration_days, price_toman, is_active,
    customization_tier, allow_theme_colors, allow_custom_banner,
    allow_section_layout, allow_custom_design_request
) VALUES
    ('basic', 'پایه (یک‌ماهه)', 'Basic (Monthly)', 30, 500000, TRUE, 'basic', FALSE, FALSE, FALSE, FALSE),
    ('pro', 'حرفه‌ای (سه‌ماهه)', 'Pro (Quarterly)', 90, 1200000, TRUE, 'pro', TRUE, TRUE, TRUE, FALSE),
    ('enterprise', 'اختصاصی (سالانه)', 'Enterprise (Annual)', 365, 4000000, TRUE, 'enterprise', TRUE, TRUE, TRUE, TRUE)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS stores (
    id BIGSERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name_fa TEXT NOT NULL,
    name_en TEXT NOT NULL,
    logo_path TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    current_plan_id BIGINT REFERENCES subscription_plans(id) ON DELETE SET NULL,
    subscription_status TEXT NOT NULL DEFAULT 'active' CHECK (subscription_status IN ('active', 'expired', 'suspended')),
    subscription_starts_at TIMESTAMPTZ,
    subscription_expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE administrators ADD COLUMN IF NOT EXISTS email TEXT UNIQUE;
ALTER TABLE administrators ADD COLUMN IF NOT EXISTS store_id BIGINT REFERENCES stores(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS subscription_payments (
    id BIGSERIAL PRIMARY KEY,
    store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    plan_id BIGINT NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
    idempotency_key TEXT NOT NULL UNIQUE,
    amount_toman BIGINT NOT NULL CHECK (amount_toman >= 0),
    payment_method TEXT NOT NULL DEFAULT 'manual',
    reference_code TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    recorded_by_admin_id BIGINT REFERENCES administrators(id) ON DELETE SET NULL,
    paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscription_history (
    id BIGSERIAL PRIMARY KEY,
    store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    plan_id BIGINT REFERENCES subscription_plans(id) ON DELETE SET NULL,
    payment_id BIGINT REFERENCES subscription_payments(id) ON DELETE SET NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    action TEXT NOT NULL CHECK (action IN ('initial', 'renew', 'suspend', 'activate')),
    days_added INTEGER NOT NULL DEFAULT 0,
    previous_expires_at TIMESTAMPTZ,
    new_expires_at TIMESTAMPTZ,
    performed_by_admin_id BIGINT REFERENCES administrators(id) ON DELETE SET NULL,
    note TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store_games (
    store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    game_id BIGINT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    is_available BOOLEAN NOT NULL DEFAULT FALSE,
    has_ps4 BOOLEAN NOT NULL DEFAULT FALSE,
    has_ps5 BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (store_id, game_id),
    CHECK (NOT is_available OR has_ps4 OR has_ps5)
);

CREATE TABLE IF NOT EXISTS store_customizations (
    store_id BIGINT PRIMARY KEY REFERENCES stores(id) ON DELETE CASCADE,
    theme_preset TEXT NOT NULL DEFAULT 'default',
    primary_color TEXT NOT NULL DEFAULT '#0070d1',
    accent_color TEXT NOT NULL DEFAULT '#00439c',
    hero_title_fa TEXT NOT NULL DEFAULT '',
    hero_title_en TEXT NOT NULL DEFAULT '',
    hero_subtitle_fa TEXT NOT NULL DEFAULT '',
    hero_subtitle_en TEXT NOT NULL DEFAULT '',
    hero_banner_path TEXT,
    section_config JSONB NOT NULL DEFAULT '["hero","featured","categories","catalog"]'::jsonb,
    social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS custom_design_requests (
    id BIGSERIAL PRIMARY KEY,
    store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    requested_by_admin_id BIGINT REFERENCES administrators(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    reference_url TEXT,
    requested_sections JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'approved', 'rejected', 'completed')),
    admin_note TEXT NOT NULL DEFAULT '',
    reviewed_by_admin_id BIGINT REFERENCES administrators(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store_requests (
    id BIGSERIAL PRIMARY KEY,
    store_name TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT NOT NULL,
    city TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    reviewed_by_admin_id BIGINT REFERENCES administrators(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS password_reset_otps (
    id BIGSERIAL PRIMARY KEY,
    administrator_id BIGINT NOT NULL REFERENCES administrators(id) ON DELETE CASCADE,
    email TEXT NOT NULL,
    otp_hmac TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Scope guest game_likes to (guest_session_id, store_id, game_id)
DROP TABLE IF EXISTS game_likes;
CREATE TABLE game_likes (
    guest_session_id BIGINT NOT NULL REFERENCES guest_sessions(id) ON DELETE CASCADE,
    store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    game_id BIGINT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (guest_session_id, store_id, game_id)
);

CREATE INDEX IF NOT EXISTS idx_stores_slug ON stores(slug);
CREATE INDEX IF NOT EXISTS idx_stores_active_sub ON stores(is_active, subscription_status, subscription_expires_at);
CREATE INDEX IF NOT EXISTS idx_administrators_store ON administrators(store_id);
CREATE INDEX IF NOT EXISTS idx_administrators_email ON administrators(email);
CREATE INDEX IF NOT EXISTS idx_store_games_store_avail ON store_games(store_id, is_available);
CREATE INDEX IF NOT EXISTS idx_store_games_game ON store_games(game_id);
CREATE INDEX IF NOT EXISTS idx_sub_payments_store ON subscription_payments(store_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS idx_sub_history_store ON subscription_history(store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_design_requests_store ON custom_design_requests(store_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_design_requests_status ON custom_design_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_store_requests_status ON store_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_password_reset_otps_email ON password_reset_otps(email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_game_likes_store_game ON game_likes(store_id, game_id);
