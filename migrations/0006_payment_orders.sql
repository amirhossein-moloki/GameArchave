-- 0006_payment_orders.sql
-- Online subscription renewal/upgrade checkout orders (Zarinpal-ready, sandbox fallback)

CREATE TABLE IF NOT EXISTS subscription_payment_orders (
    id BIGSERIAL PRIMARY KEY,
    store_id BIGINT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    plan_id BIGINT NOT NULL REFERENCES subscription_plans(id) ON DELETE RESTRICT,
    initiated_by_admin_id BIGINT REFERENCES administrators(id) ON DELETE SET NULL,
    amount_toman BIGINT NOT NULL CHECK (amount_toman >= 0),
    duration_days INTEGER NOT NULL CHECK (duration_days > 0),
    gateway TEXT NOT NULL DEFAULT 'zarinpal_sandbox',
    authority TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed')),
    ref_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    paid_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_store ON subscription_payment_orders(store_id, created_at DESC);
