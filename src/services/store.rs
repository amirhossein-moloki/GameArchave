use chrono::{DateTime, Duration as ChronoDuration, Utc};
use serde_json::{json, Value};
use sqlx::{PgPool, Row};

use crate::auth::{hash_password, AuthAdmin};
use crate::cache::RedisService;
use crate::error::{AppError, AppResult};
use crate::models::{
    CustomDesignRequest, PlanEntitlements, PublicStoreInfo, RoleCode, Store, StoreCustomization,
    StoreGameItem, StoreRequest, SubscriptionHistory, SubscriptionPayment, SubscriptionPlan,
};
use crate::services::activity;
use crate::services::taxonomy::validate_slug;

const ALLOWED_SECTIONS: &[&str] = &[
    "hero",
    "featured",
    "categories",
    "catalog",
    "most_liked",
    "banner",
];

fn default_section_config() -> Value {
    json!(["hero", "featured", "categories", "catalog"])
}

pub fn is_valid_hex_color(s: &str) -> bool {
    let bytes = s.as_bytes();
    bytes.len() == 7 && bytes[0] == b'#' && bytes[1..].iter().all(|b| b.is_ascii_hexdigit())
}

pub fn compute_store_access(
    is_active: bool,
    subscription_status: &str,
    expires_at: Option<DateTime<Utc>>,
    now: DateTime<Utc>,
) -> (bool, i64, i64) {
    let accessible =
        is_active && subscription_status == "active" && expires_at.is_some_and(|e| e > now);
    let (days, hours) = match expires_at {
        Some(exp) if exp > now => {
            let diff = exp - now;
            (diff.num_days().max(0), diff.num_hours().max(0))
        }
        _ => (0, 0),
    };
    (accessible, days, hours)
}

fn map_plan_row(r: &sqlx::postgres::PgRow) -> SubscriptionPlan {
    let created_at: DateTime<Utc> = r.get("created_at");
    SubscriptionPlan {
        id: r.get("id"),
        code: r.get("code"),
        name_fa: r.get("name_fa"),
        name_en: r.get("name_en"),
        duration_days: r.get("duration_days"),
        price_toman: r.get("price_toman"),
        is_active: r.get("is_active"),
        customization_tier: r.get("customization_tier"),
        allow_theme_colors: r.get("allow_theme_colors"),
        allow_custom_banner: r.get("allow_custom_banner"),
        allow_section_layout: r.get("allow_section_layout"),
        allow_custom_design_request: r.get("allow_custom_design_request"),
        created_at: created_at.to_rfc3339(),
    }
}

fn entitlements_from_plan(plan: Option<&SubscriptionPlan>) -> PlanEntitlements {
    match plan {
        Some(p) => PlanEntitlements {
            customization_tier: p.customization_tier.clone(),
            allow_theme_colors: p.allow_theme_colors,
            allow_custom_banner: p.allow_custom_banner,
            allow_section_layout: p.allow_section_layout,
            allow_custom_design_request: p.allow_custom_design_request,
        },
        None => PlanEntitlements::default(),
    }
}

fn apply_entitlements_to_customization(
    mut custom: StoreCustomization,
    ent: &PlanEntitlements,
) -> StoreCustomization {
    if !ent.allow_theme_colors {
        custom.theme_preset = "default".to_string();
        custom.primary_color = "#0070d1".to_string();
        custom.accent_color = "#00439c".to_string();
    }
    if !ent.allow_custom_banner {
        custom.hero_banner_path = None;
    }
    if !ent.allow_section_layout {
        custom.section_config = default_section_config();
    }
    custom
}

// --- Subscription Plans ---

pub async fn list_plans(pool: &PgPool, only_active: bool) -> AppResult<Vec<SubscriptionPlan>> {
    let sql = if only_active {
        "SELECT * FROM subscription_plans WHERE is_active = TRUE ORDER BY duration_days ASC, id ASC"
    } else {
        "SELECT * FROM subscription_plans ORDER BY duration_days ASC, id ASC"
    };
    let rows = sqlx::query(sql).fetch_all(pool).await?;
    Ok(rows.iter().map(map_plan_row).collect())
}

#[derive(Debug, Clone)]
pub struct PlanWriteInput {
    pub code: String,
    pub name_fa: String,
    pub name_en: String,
    pub duration_days: i32,
    pub price_toman: i64,
    pub is_active: bool,
    pub customization_tier: String,
    pub allow_theme_colors: bool,
    pub allow_custom_banner: bool,
    pub allow_section_layout: bool,
    pub allow_custom_design_request: bool,
}

pub async fn create_plan(
    pool: &PgPool,
    actor: &AuthAdmin,
    input: PlanWriteInput,
) -> AppResult<i64> {
    actor.require_super_admin()?;
    let code = validate_slug(&input.code)?;
    if input.duration_days <= 0 || input.price_toman < 0 {
        return Err(AppError::Validation(
            "duration_days must be > 0 and price_toman >= 0".to_string(),
        ));
    }
    if !matches!(
        input.customization_tier.as_str(),
        "basic" | "pro" | "enterprise"
    ) {
        return Err(AppError::Validation(
            "customization_tier must be basic, pro, or enterprise".to_string(),
        ));
    }

    let id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO subscription_plans (
            code, name_fa, name_en, duration_days, price_toman, is_active,
            customization_tier, allow_theme_colors, allow_custom_banner,
            allow_section_layout, allow_custom_design_request, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
        RETURNING id
        "#,
    )
    .bind(&code)
    .bind(input.name_fa.trim())
    .bind(input.name_en.trim())
    .bind(input.duration_days)
    .bind(input.price_toman)
    .bind(input.is_active)
    .bind(&input.customization_tier)
    .bind(input.allow_theme_colors)
    .bind(input.allow_custom_banner)
    .bind(input.allow_section_layout)
    .bind(input.allow_custom_design_request)
    .fetch_one(pool)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Plan code already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_plan",
        "subscription_plan",
        &id.to_string(),
        "success",
        &format!("Created plan '{code}'"),
    )
    .await;
    Ok(id)
}

pub async fn update_plan(
    pool: &PgPool,
    actor: &AuthAdmin,
    id: i64,
    input: PlanWriteInput,
) -> AppResult<()> {
    actor.require_super_admin()?;
    if input.duration_days <= 0 || input.price_toman < 0 {
        return Err(AppError::Validation(
            "duration_days must be > 0 and price_toman >= 0".to_string(),
        ));
    }
    if !matches!(
        input.customization_tier.as_str(),
        "basic" | "pro" | "enterprise"
    ) {
        return Err(AppError::Validation(
            "customization_tier must be basic, pro, or enterprise".to_string(),
        ));
    }

    let res = sqlx::query(
        r#"
        UPDATE subscription_plans
        SET name_fa = $1, name_en = $2, duration_days = $3, price_toman = $4, is_active = $5,
            customization_tier = $6, allow_theme_colors = $7, allow_custom_banner = $8,
            allow_section_layout = $9, allow_custom_design_request = $10
        WHERE id = $11
        "#,
    )
    .bind(input.name_fa.trim())
    .bind(input.name_en.trim())
    .bind(input.duration_days)
    .bind(input.price_toman)
    .bind(input.is_active)
    .bind(&input.customization_tier)
    .bind(input.allow_theme_colors)
    .bind(input.allow_custom_banner)
    .bind(input.allow_section_layout)
    .bind(input.allow_custom_design_request)
    .bind(id)
    .execute(pool)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_plan",
        "subscription_plan",
        &id.to_string(),
        "success",
        &format!("Updated plan {id}"),
    )
    .await;
    Ok(())
}

// --- Stores ---

pub async fn get_store_by_id(pool: &PgPool, store_id: i64) -> AppResult<Store> {
    let row = sqlx::query("SELECT * FROM stores WHERE id = $1")
        .bind(store_id)
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound)?;

    hydrate_store_from_row(pool, &row).await
}

pub async fn get_store_by_slug(pool: &PgPool, slug: &str) -> AppResult<Store> {
    let row = sqlx::query("SELECT * FROM stores WHERE slug = $1")
        .bind(slug.trim().to_ascii_lowercase())
        .fetch_optional(pool)
        .await?
        .ok_or(AppError::NotFound)?;

    hydrate_store_from_row(pool, &row).await
}

async fn hydrate_store_from_row(pool: &PgPool, r: &sqlx::postgres::PgRow) -> AppResult<Store> {
    let plan_id: Option<i64> = r.get("current_plan_id");
    let plan = if let Some(pid) = plan_id {
        sqlx::query("SELECT * FROM subscription_plans WHERE id = $1")
            .bind(pid)
            .fetch_optional(pool)
            .await?
            .as_ref()
            .map(map_plan_row)
    } else {
        None
    };

    let is_active: bool = r.get("is_active");
    let subscription_status: String = r.get("subscription_status");
    let starts_at: Option<DateTime<Utc>> = r.get("subscription_starts_at");
    let expires_at: Option<DateTime<Utc>> = r.get("subscription_expires_at");
    let created_at: DateTime<Utc> = r.get("created_at");
    let updated_at: DateTime<Utc> = r.get("updated_at");

    let (is_accessible, remaining_days, remaining_hours) =
        compute_store_access(is_active, &subscription_status, expires_at, Utc::now());

    Ok(Store {
        id: r.get("id"),
        slug: r.get("slug"),
        name_fa: r.get("name_fa"),
        name_en: r.get("name_en"),
        logo_path: r.get("logo_path"),
        is_active,
        current_plan_id: plan_id,
        subscription_status,
        subscription_starts_at: starts_at.map(|d| d.to_rfc3339()),
        subscription_expires_at: expires_at.map(|d| d.to_rfc3339()),
        is_accessible,
        remaining_days,
        remaining_hours,
        plan,
        created_at: created_at.to_rfc3339(),
        updated_at: updated_at.to_rfc3339(),
    })
}

pub async fn list_stores(pool: &PgPool, actor: &AuthAdmin) -> AppResult<Vec<Store>> {
    actor.require_platform_admin()?;
    let rows = sqlx::query("SELECT * FROM stores ORDER BY id DESC")
        .fetch_all(pool)
        .await?;
    let mut stores = Vec::with_capacity(rows.len());
    for r in &rows {
        stores.push(hydrate_store_from_row(pool, r).await?);
    }
    Ok(stores)
}

#[derive(Debug, Clone)]
pub struct CreateStoreInput {
    pub slug: String,
    pub name_fa: String,
    pub name_en: String,
    pub plan_id: i64,
    pub owner_email: String,
    pub owner_password: String,
    pub owner_username: Option<String>,
    pub payment_method: String,
    pub reference_code: String,
    pub note: String,
}

pub async fn create_store(
    pool: &PgPool,
    actor: &AuthAdmin,
    input: CreateStoreInput,
) -> AppResult<Store> {
    actor.require_platform_admin()?;
    let slug = validate_slug(&input.slug)?;
    if input.name_fa.trim().is_empty() || input.name_en.trim().is_empty() {
        return Err(AppError::Validation(
            "Both Persian and English store names are required".to_string(),
        ));
    }
    let email = input.owner_email.trim().to_ascii_lowercase();
    if email.is_empty() || !email.contains('@') {
        return Err(AppError::Validation("Valid owner email is required".to_string()));
    }
    let owner_username = input
        .owner_username
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string())
        .unwrap_or_else(|| format!("{slug}-owner"));

    let pw_hash = hash_password(&input.owner_password)?;

    let plan_row = sqlx::query("SELECT * FROM subscription_plans WHERE id = $1")
        .bind(input.plan_id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::Validation("Invalid subscription plan ID".to_string()))?;
    let plan = map_plan_row(&plan_row);

    let owner_role_id: i64 =
        sqlx::query_scalar("SELECT id FROM roles WHERE code = 'store_owner'")
            .fetch_one(pool)
            .await?;

    let now = Utc::now();
    let expires_at = now + ChronoDuration::days(plan.duration_days as i64);

    let mut tx = pool.begin().await?;

    let store_id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO stores (
            slug, name_fa, name_en, is_active, current_plan_id,
            subscription_status, subscription_starts_at, subscription_expires_at,
            created_at, updated_at
        )
        VALUES ($1, $2, $3, TRUE, $4, 'active', $5, $6, $5, $5)
        RETURNING id
        "#,
    )
    .bind(&slug)
    .bind(input.name_fa.trim())
    .bind(input.name_en.trim())
    .bind(plan.id)
    .bind(now)
    .bind(expires_at)
    .fetch_one(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Store slug already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    sqlx::query(
        r#"
        INSERT INTO store_customizations (store_id, updated_at)
        VALUES ($1, NOW())
        "#,
    )
    .bind(store_id)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO administrators (username, email, password_hash, role_id, store_id, is_active, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, TRUE, NOW(), NOW())
        "#,
    )
    .bind(&owner_username)
    .bind(&email)
    .bind(&pw_hash)
    .bind(owner_role_id)
    .bind(store_id)
    .execute(&mut *tx)
    .await
    .map_err(|e| match e {
        sqlx::Error::Database(de) if de.is_unique_violation() => {
            AppError::Conflict("Owner email or username already exists".to_string())
        }
        other => AppError::Database(other),
    })?;

    let init_key = format!("init-store-{store_id}-{}", now.timestamp_millis());
    let payment_id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO subscription_payments (
            store_id, plan_id, idempotency_key, amount_toman, payment_method,
            reference_code, note, recorded_by_admin_id, paid_at, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
        RETURNING id
        "#,
    )
    .bind(store_id)
    .bind(plan.id)
    .bind(&init_key)
    .bind(plan.price_toman)
    .bind(input.payment_method.trim())
    .bind(input.reference_code.trim())
    .bind(input.note.trim())
    .bind(actor.admin_id)
    .bind(now)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO subscription_history (
            store_id, plan_id, payment_id, idempotency_key, action,
            days_added, previous_expires_at, new_expires_at, performed_by_admin_id, note, created_at
        )
        VALUES ($1, $2, $3, $4, 'initial', $5, NULL, $6, $7, $8, $9)
        "#,
    )
    .bind(store_id)
    .bind(plan.id)
    .bind(payment_id)
    .bind(&init_key)
    .bind(plan.duration_days)
    .bind(expires_at)
    .bind(actor.admin_id)
    .bind(input.note.trim())
    .bind(now)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_store",
        "store",
        &store_id.to_string(),
        "success",
        &format!("Created store '{slug}' with plan '{}'", plan.code),
    )
    .await;

    get_store_by_id(pool, store_id).await
}

#[derive(Debug, Clone)]
pub struct RenewStoreInput {
    pub plan_id: i64,
    pub idempotency_key: String,
    pub amount_toman: Option<i64>,
    pub duration_days: Option<i32>,
    pub payment_method: String,
    pub reference_code: String,
    pub note: String,
}

/// Concurrency-safe, idempotent manual subscription renewal using `SELECT ... FOR UPDATE`.
pub async fn renew_store_subscription(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    store_id: i64,
    input: RenewStoreInput,
) -> AppResult<Store> {
    actor.require_platform_admin()?;
    let idem_key = input.idempotency_key.trim();
    if idem_key.is_empty() {
        return Err(AppError::Validation(
            "idempotency_key is required for subscription renewal".to_string(),
        ));
    }

    let mut tx = pool.begin().await?;

    // Lock the store row first so concurrent renewals for the same store serialize cleanly
    let store_row = sqlx::query(
        "SELECT id, slug, subscription_status, subscription_starts_at, subscription_expires_at FROM stores WHERE id = $1 FOR UPDATE",
    )
    .bind(store_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(AppError::NotFound)?;

    // Check idempotency inside transaction after acquiring the row lock
    let existing_payment: Option<i64> = sqlx::query_scalar(
        "SELECT id FROM subscription_payments WHERE idempotency_key = $1",
    )
    .bind(idem_key)
    .fetch_optional(&mut *tx)
    .await?;

    if existing_payment.is_some() {
        tx.commit().await?;
        return get_store_by_id(pool, store_id).await;
    }

    let plan_row = sqlx::query("SELECT * FROM subscription_plans WHERE id = $1")
        .bind(input.plan_id)
        .fetch_optional(&mut *tx)
        .await?
        .ok_or_else(|| AppError::Validation("Invalid subscription plan ID".to_string()))?;
    let plan = map_plan_row(&plan_row);

    let days_added = input.duration_days.unwrap_or(plan.duration_days);
    if days_added <= 0 {
        return Err(AppError::Validation(
            "duration_days must be greater than 0".to_string(),
        ));
    }
    let amount_toman = input.amount_toman.unwrap_or(plan.price_toman);
    if amount_toman < 0 {
        return Err(AppError::Validation(
            "amount_toman must be non-negative".to_string(),
        ));
    }

    let now = Utc::now();
    let prev_status: String = store_row.get("subscription_status");
    let prev_expires: Option<DateTime<Utc>> = store_row.get("subscription_expires_at");
    let prev_starts: Option<DateTime<Utc>> = store_row.get("subscription_starts_at");
    let slug: String = store_row.get("slug");

    // Deterministic renewal calculation:
    // If active and not yet expired, extend from existing `subscription_expires_at`;
    // otherwise start from `NOW()`.
    let base_time = if prev_status == "active" {
        match prev_expires {
            Some(exp) if exp > now => exp,
            _ => now,
        }
    } else {
        now
    };
    let new_expires = base_time + ChronoDuration::days(days_added as i64);
    let new_starts = prev_starts.unwrap_or(now);

    let payment_id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO subscription_payments (
            store_id, plan_id, idempotency_key, amount_toman, payment_method,
            reference_code, note, recorded_by_admin_id, paid_at, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
        RETURNING id
        "#,
    )
    .bind(store_id)
    .bind(plan.id)
    .bind(idem_key)
    .bind(amount_toman)
    .bind(if input.payment_method.trim().is_empty() {
        "manual"
    } else {
        input.payment_method.trim()
    })
    .bind(input.reference_code.trim())
    .bind(input.note.trim())
    .bind(actor.admin_id)
    .bind(now)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO subscription_history (
            store_id, plan_id, payment_id, idempotency_key, action,
            days_added, previous_expires_at, new_expires_at, performed_by_admin_id, note, created_at
        )
        VALUES ($1, $2, $3, $4, 'renew', $5, $6, $7, $8, $9, $10)
        "#,
    )
    .bind(store_id)
    .bind(plan.id)
    .bind(payment_id)
    .bind(idem_key)
    .bind(days_added)
    .bind(prev_expires)
    .bind(new_expires)
    .bind(actor.admin_id)
    .bind(input.note.trim())
    .bind(now)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        UPDATE stores
        SET current_plan_id = $1, subscription_status = 'active',
            subscription_starts_at = $2, subscription_expires_at = $3, updated_at = NOW()
        WHERE id = $4
        "#,
    )
    .bind(plan.id)
    .bind(new_starts)
    .bind(new_expires)
    .bind(store_id)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;
    redis.invalidate_prefix(&format!("store:public:{slug}")).await;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "renew_store_subscription",
        "store",
        &store_id.to_string(),
        "success",
        &format!("Renewed store '{slug}' for {days_added} days (plan '{}')", plan.code),
    )
    .await;

    get_store_by_id(pool, store_id).await
}

pub async fn update_store_status(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    store_id: i64,
    is_active: bool,
    subscription_status: &str,
) -> AppResult<Store> {
    actor.require_platform_admin()?;
    if !matches!(subscription_status, "active" | "expired" | "suspended") {
        return Err(AppError::Validation(
            "subscription_status must be 'active', 'expired', or 'suspended'".to_string(),
        ));
    }

    let slug: String = sqlx::query_scalar(
        "UPDATE stores SET is_active = $1, subscription_status = $2, updated_at = NOW() WHERE id = $3 RETURNING slug",
    )
    .bind(is_active)
    .bind(subscription_status)
    .bind(store_id)
    .fetch_optional(pool)
    .await?
    .ok_or(AppError::NotFound)?;

    redis.invalidate_prefix(&format!("store:public:{slug}")).await;
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_store_status",
        "store",
        &store_id.to_string(),
        "success",
        &format!("Updated store '{slug}' active={is_active}, status={subscription_status}"),
    )
    .await;

    get_store_by_id(pool, store_id).await
}

pub async fn get_store_billing(
    pool: &PgPool,
    store_id: i64,
) -> AppResult<(Vec<SubscriptionPayment>, Vec<SubscriptionHistory>)> {
    let payment_rows = sqlx::query(
        "SELECT * FROM subscription_payments WHERE store_id = $1 ORDER BY paid_at DESC, id DESC",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await?;

    let payments = payment_rows
        .into_iter()
        .map(|r| {
            let paid_at: DateTime<Utc> = r.get("paid_at");
            let created_at: DateTime<Utc> = r.get("created_at");
            SubscriptionPayment {
                id: r.get("id"),
                store_id: r.get("store_id"),
                plan_id: r.get("plan_id"),
                idempotency_key: r.get("idempotency_key"),
                amount_toman: r.get("amount_toman"),
                payment_method: r.get("payment_method"),
                reference_code: r.get("reference_code"),
                note: r.get("note"),
                recorded_by_admin_id: r.get("recorded_by_admin_id"),
                paid_at: paid_at.to_rfc3339(),
                created_at: created_at.to_rfc3339(),
            }
        })
        .collect();

    let history_rows = sqlx::query(
        "SELECT * FROM subscription_history WHERE store_id = $1 ORDER BY created_at DESC, id DESC",
    )
    .bind(store_id)
    .fetch_all(pool)
    .await?;

    let history = history_rows
        .into_iter()
        .map(|r| {
            let prev: Option<DateTime<Utc>> = r.get("previous_expires_at");
            let next: Option<DateTime<Utc>> = r.get("new_expires_at");
            let created_at: DateTime<Utc> = r.get("created_at");
            SubscriptionHistory {
                id: r.get("id"),
                store_id: r.get("store_id"),
                plan_id: r.get("plan_id"),
                payment_id: r.get("payment_id"),
                idempotency_key: r.get("idempotency_key"),
                action: r.get("action"),
                days_added: r.get("days_added"),
                previous_expires_at: prev.map(|d| d.to_rfc3339()),
                new_expires_at: next.map(|d| d.to_rfc3339()),
                performed_by_admin_id: r.get("performed_by_admin_id"),
                note: r.get("note"),
                created_at: created_at.to_rfc3339(),
            }
        })
        .collect();

    Ok((payments, history))
}

// --- Public Storefront Resolution ---

pub async fn resolve_accessible_public_store(pool: &PgPool, slug: &str) -> AppResult<Store> {
    let store = get_store_by_slug(pool, slug).await?;
    if !store.is_accessible {
        return Err(AppError::ServiceUnavailable(
            "Store is currently unavailable or subscription has expired".to_string(),
        ));
    }
    Ok(store)
}

pub async fn get_public_store_info(
    pool: &PgPool,
    redis: &RedisService,
    slug: &str,
) -> AppResult<PublicStoreInfo> {
    let slug_norm = slug.trim().to_ascii_lowercase();
    let cache_key = format!("store:public:{slug_norm}");
    if let Some(cached) = redis.get_json::<PublicStoreInfo>(&cache_key).await {
        return Ok(cached);
    }

    let store = resolve_accessible_public_store(pool, &slug_norm).await?;
    let entitlements = entitlements_from_plan(store.plan.as_ref());
    let raw_custom = fetch_raw_customization(pool, store.id).await?;
    let customization = apply_entitlements_to_customization(raw_custom, &entitlements);

    let info = PublicStoreInfo {
        id: store.id,
        slug: store.slug,
        name_fa: store.name_fa,
        name_en: store.name_en,
        logo_path: store.logo_path,
        customization,
        entitlements,
    };
    redis.set_json(&cache_key, &info).await;
    Ok(info)
}

// --- Store Owner Panel ---

async fn require_accessible_store_for_owner(pool: &PgPool, store_id: i64) -> AppResult<Store> {
    let store = get_store_by_id(pool, store_id).await?;
    if !store.is_accessible {
        return Err(AppError::Forbidden);
    }
    Ok(store)
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct StoreDashboard {
    pub store: Store,
    pub entitlements: PlanEntitlements,
    pub total_published_games: i64,
    pub enabled_games_count: i64,
}

pub async fn get_store_dashboard(pool: &PgPool, store_id: i64) -> AppResult<StoreDashboard> {
    let store = get_store_by_id(pool, store_id).await?;
    let entitlements = entitlements_from_plan(store.plan.as_ref());

    let total_published_games: i64 =
        sqlx::query_scalar("SELECT COUNT(*) FROM games WHERE status = 'published'")
            .fetch_one(pool)
            .await?;

    let enabled_games_count: i64 = sqlx::query_scalar(
        r#"
        SELECT COUNT(*)
        FROM store_games sg
        JOIN games g ON g.id = sg.game_id
        WHERE sg.store_id = $1 AND sg.is_available = TRUE AND g.status = 'published'
        "#,
    )
    .bind(store_id)
    .fetch_one(pool)
    .await?;

    Ok(StoreDashboard {
        store,
        entitlements,
        total_published_games,
        enabled_games_count,
    })
}

pub async fn list_store_games(
    pool: &PgPool,
    store_id: i64,
    q: Option<&str>,
) -> AppResult<Vec<StoreGameItem>> {
    let search = q.map(str::trim).filter(|s| !s.is_empty());
    let pat = search.map(|s| format!("%{s}%"));

    let rows = sqlx::query(
        r#"
        SELECT g.id AS game_id, g.slug, g.ps4_cover_path, g.ps5_cover_path,
               g.release_date, g.is_featured,
               COALESCE(gt_fa.title, g.slug) AS title_fa,
               COALESCE(gt_en.title, '') AS title_en,
               EXISTS (
                   SELECT 1 FROM game_platforms gp
                   JOIN platforms p ON p.id = gp.platform_id
                   WHERE gp.game_id = g.id AND p.code = 'ps4'
               ) AS master_has_ps4,
               EXISTS (
                   SELECT 1 FROM game_platforms gp
                   JOIN platforms p ON p.id = gp.platform_id
                   WHERE gp.game_id = g.id AND p.code = 'ps5'
               ) AS master_has_ps5,
               COALESCE(sg.is_available, FALSE) AS is_available,
               COALESCE(sg.has_ps4, FALSE) AS has_ps4,
               COALESCE(sg.has_ps5, FALSE) AS has_ps5,
               COALESCE(
                   (
                       SELECT ARRAY_AGG(ct.name ORDER BY c.display_order ASC, c.id ASC)
                       FROM game_categories gc
                       JOIN categories c ON c.id = gc.category_id
                       JOIN category_translations ct ON ct.category_id = c.id AND ct.language_code = 'fa'
                       WHERE gc.game_id = g.id
                   ),
                   ARRAY[]::TEXT[]
               ) AS categories,
               sg.updated_at
        FROM games g
        LEFT JOIN game_translations gt_fa ON gt_fa.game_id = g.id AND gt_fa.language_code = 'fa'
        LEFT JOIN game_translations gt_en ON gt_en.game_id = g.id AND gt_en.language_code = 'en'
        LEFT JOIN store_games sg ON sg.game_id = g.id AND sg.store_id = $1
        WHERE g.status = 'published'
          AND ($2::text IS NULL OR g.slug ILIKE $2 OR gt_fa.title ILIKE $2 OR gt_en.title ILIKE $2)
        ORDER BY COALESCE(sg.is_available, FALSE) DESC, g.release_date DESC NULLS LAST, g.id DESC
        "#,
    )
    .bind(store_id)
    .bind(pat)
    .fetch_all(pool)
    .await?;

    Ok(rows
        .into_iter()
        .map(|r| {
            let release_date: Option<chrono::NaiveDate> = r.get("release_date");
            let updated_at: Option<DateTime<Utc>> = r.get("updated_at");
            StoreGameItem {
                game_id: r.get("game_id"),
                slug: r.get("slug"),
                title_fa: r.get("title_fa"),
                title_en: r.get("title_en"),
                ps4_cover_path: r.get("ps4_cover_path"),
                ps5_cover_path: r.get("ps5_cover_path"),
                release_date: release_date.map(|d| d.format("%Y-%m-%d").to_string()),
                is_featured: r.get("is_featured"),
                master_has_ps4: r.get("master_has_ps4"),
                master_has_ps5: r.get("master_has_ps5"),
                is_available: r.get("is_available"),
                has_ps4: r.get("has_ps4"),
                has_ps5: r.get("has_ps5"),
                categories: r.get("categories"),
                updated_at: updated_at.map(|d| d.to_rfc3339()),
            }
        })
        .collect())
}

pub async fn upsert_store_game(
    pool: &PgPool,
    actor: &AuthAdmin,
    store_id: i64,
    game_id: i64,
    is_available: bool,
    has_ps4: bool,
    has_ps5: bool,
) -> AppResult<StoreGameItem> {
    require_accessible_store_for_owner(pool, store_id).await?;

    let master = sqlx::query(
        r#"
        SELECT g.id,
               EXISTS (
                   SELECT 1 FROM game_platforms gp JOIN platforms p ON p.id = gp.platform_id
                   WHERE gp.game_id = g.id AND p.code = 'ps4'
               ) AS master_has_ps4,
               EXISTS (
                   SELECT 1 FROM game_platforms gp JOIN platforms p ON p.id = gp.platform_id
                   WHERE gp.game_id = g.id AND p.code = 'ps5'
               ) AS master_has_ps5
        FROM games g
        WHERE g.id = $1 AND g.status = 'published'
        "#,
    )
    .bind(game_id)
    .fetch_optional(pool)
    .await?
    .ok_or(AppError::NotFound)?;

    let master_has_ps4: bool = master.get("master_has_ps4");
    let master_has_ps5: bool = master.get("master_has_ps5");

    if has_ps4 && !master_has_ps4 {
        return Err(AppError::Validation(
            "Master game does not support PS4".to_string(),
        ));
    }
    if has_ps5 && !master_has_ps5 {
        return Err(AppError::Validation(
            "Master game does not support PS5".to_string(),
        ));
    }
    if is_available && !has_ps4 && !has_ps5 {
        return Err(AppError::Validation(
            "At least one platform (has_ps4 or has_ps5) must be enabled when is_available is true"
                .to_string(),
        ));
    }

    sqlx::query(
        r#"
        INSERT INTO store_games (store_id, game_id, is_available, has_ps4, has_ps5, updated_at)
        VALUES ($1, $2, $3, $4, $5, NOW())
        ON CONFLICT (store_id, game_id) DO UPDATE
        SET is_available = EXCLUDED.is_available,
            has_ps4 = EXCLUDED.has_ps4,
            has_ps5 = EXCLUDED.has_ps5,
            updated_at = NOW()
        "#,
    )
    .bind(store_id)
    .bind(game_id)
    .bind(is_available)
    .bind(has_ps4)
    .bind(has_ps5)
    .execute(pool)
    .await?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "upsert_store_game",
        "store_game",
        &format!("{store_id}:{game_id}"),
        "success",
        &format!("available={is_available}, ps4={has_ps4}, ps5={has_ps5}"),
    )
    .await;

    let items = list_store_games(pool, store_id, None).await?;
    items
        .into_iter()
        .find(|i| i.game_id == game_id)
        .ok_or(AppError::NotFound)
}

async fn fetch_raw_customization(pool: &PgPool, store_id: i64) -> AppResult<StoreCustomization> {
    let row = sqlx::query(
        r#"
        INSERT INTO store_customizations (store_id, updated_at)
        VALUES ($1, NOW())
        ON CONFLICT (store_id) DO UPDATE SET store_id = EXCLUDED.store_id
        RETURNING *
        "#,
    )
    .bind(store_id)
    .fetch_one(pool)
    .await?;

    let updated_at: DateTime<Utc> = row.get("updated_at");
    Ok(StoreCustomization {
        store_id: row.get("store_id"),
        theme_preset: row.get("theme_preset"),
        primary_color: row.get("primary_color"),
        accent_color: row.get("accent_color"),
        hero_title_fa: row.get("hero_title_fa"),
        hero_title_en: row.get("hero_title_en"),
        hero_subtitle_fa: row.get("hero_subtitle_fa"),
        hero_subtitle_en: row.get("hero_subtitle_en"),
        hero_banner_path: row.get("hero_banner_path"),
        section_config: row.get("section_config"),
        social_links: row.get("social_links"),
        updated_at: updated_at.to_rfc3339(),
    })
}

pub async fn get_store_customization(
    pool: &PgPool,
    store_id: i64,
) -> AppResult<(StoreCustomization, PlanEntitlements)> {
    let store = get_store_by_id(pool, store_id).await?;
    let entitlements = entitlements_from_plan(store.plan.as_ref());
    let custom = fetch_raw_customization(pool, store_id).await?;
    Ok((custom, entitlements))
}

#[derive(Debug, Clone)]
pub struct UpdateCustomizationInput {
    pub theme_preset: Option<String>,
    pub primary_color: Option<String>,
    pub accent_color: Option<String>,
    pub hero_title_fa: Option<String>,
    pub hero_title_en: Option<String>,
    pub hero_subtitle_fa: Option<String>,
    pub hero_subtitle_en: Option<String>,
    pub section_config: Option<Value>,
    pub social_links: Option<Value>,
}

pub async fn update_store_customization(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    store_id: i64,
    input: UpdateCustomizationInput,
) -> AppResult<StoreCustomization> {
    let store = require_accessible_store_for_owner(pool, store_id).await?;
    let entitlements = entitlements_from_plan(store.plan.as_ref());
    let current = fetch_raw_customization(pool, store_id).await?;

    if input.theme_preset.is_some()
        || input.primary_color.is_some()
        || input.accent_color.is_some()
    {
        if !entitlements.allow_theme_colors {
            return Err(AppError::Forbidden);
        }
    }

    if input.section_config.is_some() && !entitlements.allow_section_layout {
        return Err(AppError::Forbidden);
    }

    let primary_color = match input.primary_color {
        Some(c) => {
            let trimmed = c.trim().to_string();
            if !is_valid_hex_color(&trimmed) {
                return Err(AppError::Validation(
                    "primary_color must be a valid #RRGGBB hex color".to_string(),
                ));
            }
            trimmed
        }
        None => current.primary_color,
    };

    let accent_color = match input.accent_color {
        Some(c) => {
            let trimmed = c.trim().to_string();
            if !is_valid_hex_color(&trimmed) {
                return Err(AppError::Validation(
                    "accent_color must be a valid #RRGGBB hex color".to_string(),
                ));
            }
            trimmed
        }
        None => current.accent_color,
    };

    let section_config = match input.section_config {
        Some(val) => {
            let arr = val.as_array().ok_or_else(|| {
                AppError::Validation("section_config must be a JSON array".to_string())
            })?;
            for item in arr {
                let s = item.as_str().ok_or_else(|| {
                    AppError::Validation("section_config entries must be strings".to_string())
                })?;
                if !ALLOWED_SECTIONS.contains(&s) {
                    return Err(AppError::Validation(format!(
                        "Unsupported section key in section_config: '{s}'"
                    )));
                }
            }
            val
        }
        None => current.section_config,
    };

    let theme_preset = input
        .theme_preset
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(current.theme_preset);

    sqlx::query(
        r#"
        UPDATE store_customizations
        SET theme_preset = $1, primary_color = $2, accent_color = $3,
            hero_title_fa = $4, hero_title_en = $5,
            hero_subtitle_fa = $6, hero_subtitle_en = $7,
            section_config = $8, social_links = $9, updated_at = NOW()
        WHERE store_id = $10
        "#,
    )
    .bind(theme_preset)
    .bind(primary_color)
    .bind(accent_color)
    .bind(input.hero_title_fa.unwrap_or(current.hero_title_fa))
    .bind(input.hero_title_en.unwrap_or(current.hero_title_en))
    .bind(input.hero_subtitle_fa.unwrap_or(current.hero_subtitle_fa))
    .bind(input.hero_subtitle_en.unwrap_or(current.hero_subtitle_en))
    .bind(section_config)
    .bind(input.social_links.unwrap_or(current.social_links))
    .bind(store_id)
    .execute(pool)
    .await?;

    redis
        .invalidate_prefix(&format!("store:public:{}", store.slug))
        .await;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_store_customization",
        "store_customization",
        &store_id.to_string(),
        "success",
        "Updated store customization",
    )
    .await;

    fetch_raw_customization(pool, store_id).await
}

pub async fn update_store_banner(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    store_id: i64,
    banner_path: &str,
) -> AppResult<StoreCustomization> {
    let store = require_accessible_store_for_owner(pool, store_id).await?;
    let entitlements = entitlements_from_plan(store.plan.as_ref());
    if !entitlements.allow_custom_banner {
        return Err(AppError::Forbidden);
    }

    sqlx::query(
        r#"
        INSERT INTO store_customizations (store_id, hero_banner_path, updated_at)
        VALUES ($1, $2, NOW())
        ON CONFLICT (store_id) DO UPDATE SET hero_banner_path = EXCLUDED.hero_banner_path, updated_at = NOW()
        "#,
    )
    .bind(store_id)
    .bind(banner_path)
    .execute(pool)
    .await?;

    redis
        .invalidate_prefix(&format!("store:public:{}", store.slug))
        .await;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_store_banner",
        "store_customization",
        &store_id.to_string(),
        "success",
        "Updated store hero banner",
    )
    .await;

    fetch_raw_customization(pool, store_id).await
}

pub async fn update_store_logo(
    pool: &PgPool,
    redis: &RedisService,
    actor: &AuthAdmin,
    store_id: i64,
    logo_path: &str,
) -> AppResult<String> {
    let store = require_accessible_store_for_owner(pool, store_id).await?;

    sqlx::query("UPDATE stores SET logo_path = $1, updated_at = NOW() WHERE id = $2")
        .bind(logo_path)
        .bind(store_id)
        .execute(pool)
        .await?;

    redis
        .invalidate_prefix(&format!("store:public:{}", store.slug))
        .await;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_store_logo",
        "store",
        &store_id.to_string(),
        "success",
        "Updated store logo",
    )
    .await;

    Ok(logo_path.to_string())
}

// --- Custom Design Requests ---

fn map_design_request_row(r: &sqlx::postgres::PgRow) -> CustomDesignRequest {
    let reviewed_at: Option<DateTime<Utc>> = r.get("reviewed_at");
    let created_at: DateTime<Utc> = r.get("created_at");
    let updated_at: DateTime<Utc> = r.get("updated_at");
    CustomDesignRequest {
        id: r.get("id"),
        store_id: r.get("store_id"),
        store_slug: r.try_get("store_slug").ok(),
        store_name_fa: r.try_get("store_name_fa").ok(),
        requested_by_admin_id: r.get("requested_by_admin_id"),
        title: r.get("title"),
        description: r.get("description"),
        reference_url: r.get("reference_url"),
        requested_sections: r.get("requested_sections"),
        status: r.get("status"),
        admin_note: r.get("admin_note"),
        reviewed_by_admin_id: r.get("reviewed_by_admin_id"),
        reviewed_at: reviewed_at.map(|d| d.to_rfc3339()),
        created_at: created_at.to_rfc3339(),
        updated_at: updated_at.to_rfc3339(),
    }
}

pub async fn list_store_design_requests(
    pool: &PgPool,
    store_id: i64,
) -> AppResult<Vec<CustomDesignRequest>> {
    let rows = sqlx::query(
        r#"
        SELECT r.*, s.slug AS store_slug, s.name_fa AS store_name_fa
        FROM custom_design_requests r
        JOIN stores s ON s.id = r.store_id
        WHERE r.store_id = $1
        ORDER BY r.created_at DESC, r.id DESC
        "#,
    )
    .bind(store_id)
    .fetch_all(pool)
    .await?;

    Ok(rows.iter().map(map_design_request_row).collect())
}

pub async fn create_design_request(
    pool: &PgPool,
    actor: &AuthAdmin,
    store_id: i64,
    title: &str,
    description: &str,
    reference_url: Option<&str>,
    requested_sections: Option<Value>,
) -> AppResult<CustomDesignRequest> {
    let store = require_accessible_store_for_owner(pool, store_id).await?;
    let entitlements = entitlements_from_plan(store.plan.as_ref());
    if !entitlements.allow_custom_design_request {
        return Err(AppError::Forbidden);
    }

    let title = title.trim();
    let description = description.trim();
    if title.is_empty() || description.is_empty() {
        return Err(AppError::Validation(
            "Title and description are required".to_string(),
        ));
    }

    let sections = requested_sections.unwrap_or_else(|| json!([]));
    let id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO custom_design_requests (
            store_id, requested_by_admin_id, title, description, reference_url,
            requested_sections, status, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, 'pending', NOW(), NOW())
        RETURNING id
        "#,
    )
    .bind(store_id)
    .bind(actor.admin_id)
    .bind(title)
    .bind(description)
    .bind(reference_url.map(str::trim).filter(|s| !s.is_empty()))
    .bind(sections)
    .fetch_one(pool)
    .await?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "create_design_request",
        "custom_design_request",
        &id.to_string(),
        "success",
        &format!("Submitted design request '{title}'"),
    )
    .await;

    let row = sqlx::query(
        r#"
        SELECT r.*, s.slug AS store_slug, s.name_fa AS store_name_fa
        FROM custom_design_requests r
        JOIN stores s ON s.id = r.store_id
        WHERE r.id = $1
        "#,
    )
    .bind(id)
    .fetch_one(pool)
    .await?;

    Ok(map_design_request_row(&row))
}

pub async fn list_admin_design_requests(
    pool: &PgPool,
    actor: &AuthAdmin,
    status_filter: Option<&str>,
) -> AppResult<Vec<CustomDesignRequest>> {
    actor.require_platform_admin()?;
    let rows = sqlx::query(
        r#"
        SELECT r.*, s.slug AS store_slug, s.name_fa AS store_name_fa
        FROM custom_design_requests r
        JOIN stores s ON s.id = r.store_id
        WHERE ($1::text IS NULL OR r.status = $1)
        ORDER BY r.created_at DESC, r.id DESC
        "#,
    )
    .bind(status_filter.map(str::trim).filter(|s| !s.is_empty()))
    .fetch_all(pool)
    .await?;

    Ok(rows.iter().map(map_design_request_row).collect())
}

pub async fn review_admin_design_request(
    pool: &PgPool,
    actor: &AuthAdmin,
    id: i64,
    status: &str,
    admin_note: &str,
) -> AppResult<CustomDesignRequest> {
    actor.require_platform_admin()?;
    if !matches!(
        status,
        "pending" | "in_review" | "approved" | "rejected" | "completed"
    ) {
        return Err(AppError::Validation(
            "Invalid custom design request status".to_string(),
        ));
    }

    let res = sqlx::query(
        r#"
        UPDATE custom_design_requests
        SET status = $1, admin_note = $2, reviewed_by_admin_id = $3, reviewed_at = NOW(), updated_at = NOW()
        WHERE id = $4
        "#,
    )
    .bind(status)
    .bind(admin_note.trim())
    .bind(actor.admin_id)
    .bind(id)
    .execute(pool)
    .await?;

    if res.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "review_design_request",
        "custom_design_request",
        &id.to_string(),
        "success",
        &format!("Set design request {id} status={status}"),
    )
    .await;

    let row = sqlx::query(
        r#"
        SELECT r.*, s.slug AS store_slug, s.name_fa AS store_name_fa
        FROM custom_design_requests r
        JOIN stores s ON s.id = r.store_id
        WHERE r.id = $1
        "#,
    )
    .bind(id)
    .fetch_one(pool)
    .await?;

    Ok(map_design_request_row(&row))
}

// --- Store Onboarding Requests ---

fn map_store_request_row(r: &sqlx::postgres::PgRow) -> StoreRequest {
    let created_at: DateTime<Utc> = r.get("created_at");
    let updated_at: DateTime<Utc> = r.get("updated_at");
    StoreRequest {
        id: r.get("id"),
        store_name: r.get("store_name"),
        owner_name: r.get("owner_name"),
        phone: r.get("phone"),
        email: r.get("email"),
        city: r.get("city"),
        note: r.get("note"),
        status: r.get("status"),
        reviewed_by_admin_id: r.get("reviewed_by_admin_id"),
        created_at: created_at.to_rfc3339(),
        updated_at: updated_at.to_rfc3339(),
    }
}

pub async fn create_store_request(
    pool: &PgPool,
    store_name: &str,
    owner_name: &str,
    phone: &str,
    email: &str,
    city: &str,
    note: &str,
) -> AppResult<StoreRequest> {
    let (store_name, owner_name, phone, email) = (
        store_name.trim(),
        owner_name.trim(),
        phone.trim(),
        email.trim().to_ascii_lowercase(),
    );
    if store_name.is_empty() || owner_name.is_empty() || phone.is_empty() || !email.contains('@') {
        return Err(AppError::Validation(
            "store_name, owner_name, phone, and a valid email are required".to_string(),
        ));
    }

    let row = sqlx::query(
        r#"
        INSERT INTO store_requests (store_name, owner_name, phone, email, city, note, status, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, 'pending', NOW(), NOW())
        RETURNING *
        "#,
    )
    .bind(store_name)
    .bind(owner_name)
    .bind(phone)
    .bind(&email)
    .bind(city.trim())
    .bind(note.trim())
    .fetch_one(pool)
    .await?;

    Ok(map_store_request_row(&row))
}

pub async fn list_admin_store_requests(
    pool: &PgPool,
    actor: &AuthAdmin,
    status_filter: Option<&str>,
) -> AppResult<Vec<StoreRequest>> {
    actor.require_platform_admin()?;
    let rows = sqlx::query(
        r#"
        SELECT * FROM store_requests
        WHERE ($1::text IS NULL OR status = $1)
        ORDER BY created_at DESC, id DESC
        "#,
    )
    .bind(status_filter.map(str::trim).filter(|s| !s.is_empty()))
    .fetch_all(pool)
    .await?;

    Ok(rows.iter().map(map_store_request_row).collect())
}

pub async fn review_admin_store_request(
    pool: &PgPool,
    actor: &AuthAdmin,
    id: i64,
    status: &str,
) -> AppResult<StoreRequest> {
    actor.require_platform_admin()?;
    if !matches!(status, "pending" | "approved" | "rejected") {
        return Err(AppError::Validation(
            "status must be pending, approved, or rejected".to_string(),
        ));
    }

    let row = sqlx::query(
        r#"
        UPDATE store_requests
        SET status = $1, reviewed_by_admin_id = $2, updated_at = NOW()
        WHERE id = $3
        RETURNING *
        "#,
    )
    .bind(status)
    .bind(actor.admin_id)
    .bind(id)
    .fetch_optional(pool)
    .await?
    .ok_or(AppError::NotFound)?;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "review_store_request",
        "store_request",
        &id.to_string(),
        "success",
        &format!("Set store request {id} status={status}"),
    )
    .await;

    Ok(map_store_request_row(&row))
}

// Keep RoleCode imported cleanly if needed in tests
pub fn _role_marker(_: RoleCode) {}

// --- Online Subscription Checkout (Zibal IPG v1 + local sandbox fallback) ---

const ZIBAL_REQUEST_URL: &str = "https://gateway.zibal.ir/v1/request";
const ZIBAL_VERIFY_URL: &str = "https://gateway.zibal.ir/v1/verify";

fn zibal_http_client() -> AppResult<reqwest::Client> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .map_err(|e| AppError::Internal(format!("HTTP client init error: {e}")))
}

#[derive(serde::Deserialize)]
struct ZibalRequestResp {
    result: i32,
    #[serde(default)]
    message: String,
    #[serde(rename = "trackId")]
    track_id: Option<i64>,
}

#[derive(serde::Deserialize)]
struct ZibalVerifyResp {
    result: i32,
    #[serde(default)]
    message: String,
    #[serde(default)]
    amount: Option<i64>,
    #[serde(rename = "refNumber")]
    ref_number: Option<i64>,
}

async fn zibal_create_track_id(
    config: &crate::config::AppConfig,
    amount_toman: i64,
    order_id_hint: &str,
    description: &str,
) -> AppResult<i64> {
    let amount_rial = amount_toman
        .checked_mul(10)
        .ok_or_else(|| AppError::Validation("Payment amount overflow".to_string()))?;
    if amount_rial < 1000 {
        return Err(AppError::Validation(
            "Amount must be at least 1,000 Rials".to_string(),
        ));
    }

    let client = zibal_http_client()?;
    let payload = serde_json::json!({
        "merchant": config.zibal_merchant,
        "amount": amount_rial,
        "callbackUrl": config.zibal_callback_url,
        "orderId": order_id_hint,
        "description": description,
    });

    let resp: ZibalRequestResp = client
        .post(ZIBAL_REQUEST_URL)
        .json(&payload)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Zibal request error: {e}")))?
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("Zibal response parse error: {e}")))?;

    if resp.result != 100 {
        return Err(AppError::Validation(format!(
            "Zibal request rejected (code {}): {}",
            resp.result, resp.message
        )));
    }

    resp.track_id
        .ok_or_else(|| AppError::Internal("Zibal did not return trackId".to_string()))
}

async fn zibal_verify_transaction(
    config: &crate::config::AppConfig,
    authority: &str,
    expected_amount_toman: i64,
) -> AppResult<String> {
    let track_id: i64 = authority
        .parse()
        .map_err(|_| AppError::Validation("Invalid Zibal trackId".to_string()))?;
    let expected_rial = expected_amount_toman
        .checked_mul(10)
        .ok_or_else(|| AppError::Internal("Expected amount overflow".to_string()))?;

    let client = zibal_http_client()?;
    let payload = serde_json::json!({
        "merchant": config.zibal_merchant,
        "trackId": track_id,
    });

    let resp: ZibalVerifyResp = client
        .post(ZIBAL_VERIFY_URL)
        .json(&payload)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Zibal verify error: {e}")))?
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("Zibal verify parse error: {e}")))?;

    if resp.result != 100 && resp.result != 201 {
        return Err(AppError::Validation(format!(
            "Payment verification failed (code {}): {}",
            resp.result, resp.message
        )));
    }

    // Security: strictly validate paid Rial amount matches server-recorded order amount
    match (resp.result, resp.amount) {
        (100, Some(paid_rial)) if paid_rial == expected_rial => {}
        (100, _) => {
            return Err(AppError::Validation(
                "Payment amount mismatch detected".to_string(),
            ));
        }
        (201, Some(paid_rial)) if paid_rial != expected_rial => {
            return Err(AppError::Validation(
                "Payment amount mismatch detected".to_string(),
            ));
        }
        _ => {}
    }

    Ok(resp
        .ref_number
        .map(|n| n.to_string())
        .unwrap_or_else(|| format!("ZB-{track_id}")))
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct CheckoutOrderResponse {
    pub order_id: i64,
    pub authority: String,
    pub store_id: i64,
    pub store_name_fa: String,
    pub plan_id: i64,
    pub plan_name_fa: String,
    pub amount_toman: i64,
    pub duration_days: i32,
    pub gateway: String,
    pub status: String,
    pub ref_id: Option<String>,
    pub current_expires_at: Option<DateTime<Utc>>,
    pub new_expires_at: DateTime<Utc>,
    pub checkout_url: String,
}

fn compute_stacked_expiry(
    status: &str,
    expires_at: Option<DateTime<Utc>>,
    duration_days: i32,
    now: DateTime<Utc>,
) -> DateTime<Utc> {
    let base = if status == "active" {
        match expires_at {
            Some(exp) if exp > now => exp,
            _ => now,
        }
    } else {
        now
    };
    base + ChronoDuration::days(duration_days as i64)
}

pub async fn create_checkout_order(
    pool: &PgPool,
    config: &crate::config::AppConfig,
    actor: &AuthAdmin,
    store_id: i64,
    plan_id: i64,
) -> AppResult<CheckoutOrderResponse> {
    let store_row = sqlx::query(
        "SELECT id, name_fa, subscription_status, subscription_expires_at FROM stores WHERE id = $1",
    )
    .bind(store_id)
    .fetch_optional(pool)
    .await?
    .ok_or(AppError::NotFound)?;

    let plan_row = sqlx::query(
        "SELECT id, name_fa, duration_days, price_toman FROM subscription_plans WHERE id = $1 AND is_active = TRUE",
    )
    .bind(plan_id)
    .fetch_optional(pool)
    .await?
    .ok_or_else(|| AppError::Validation("Invalid or inactive subscription plan".to_string()))?;

    let amount_toman: i64 = plan_row.get("price_toman");
    let duration_days: i32 = plan_row.get("duration_days");
    let plan_name_fa: String = plan_row.get("name_fa");
    let store_name_fa: String = store_row.get("name_fa");
    let sub_status: String = store_row.get("subscription_status");
    let cur_expires: Option<DateTime<Utc>> = store_row.get("subscription_expires_at");

    let use_zibal = !config.zibal_merchant.is_empty();
    let (gateway, authority, checkout_url) = if use_zibal {
        let hint = format!("store-{store_id}-plan-{plan_id}-{}", &uuid::Uuid::new_v4().simple().to_string()[..8]);
        let desc = format!("تمدید اشتراک {plan_name_fa} - {store_name_fa}");
        let track_id = zibal_create_track_id(config, amount_toman, &hint, &desc).await?;
        let auth = track_id.to_string();
        (
            "zibal".to_string(),
            auth.clone(),
            format!("https://gateway.zibal.ir/start/{track_id}"),
        )
    } else {
        let auth = format!("SBX-{}", uuid::Uuid::new_v4().simple());
        let url = format!("/store/admin/billing/pay?authority={auth}");
        ("zibal_sandbox".to_string(), auth, url)
    };

    let now = Utc::now();
    let new_expires = compute_stacked_expiry(&sub_status, cur_expires, duration_days, now);

    let order_id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO subscription_payment_orders (
            store_id, plan_id, initiated_by_admin_id, amount_toman, duration_days, gateway, authority, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
        RETURNING id
        "#,
    )
    .bind(store_id)
    .bind(plan_id)
    .bind(actor.admin_id)
    .bind(amount_toman)
    .bind(duration_days)
    .bind(&gateway)
    .bind(&authority)
    .fetch_one(pool)
    .await?;

    Ok(CheckoutOrderResponse {
        order_id,
        checkout_url,
        authority,
        store_id,
        store_name_fa,
        plan_id,
        plan_name_fa,
        amount_toman,
        duration_days,
        gateway,
        status: "pending".to_string(),
        ref_id: None,
        current_expires_at: cur_expires,
        new_expires_at: new_expires,
    })
}

pub async fn get_checkout_order(
    pool: &PgPool,
    store_id: i64,
    authority: &str,
) -> AppResult<CheckoutOrderResponse> {
    let row = sqlx::query(
        r#"
        SELECT o.id, o.authority, o.store_id, s.name_fa AS store_name_fa,
               o.plan_id, p.name_fa AS plan_name_fa, o.amount_toman, o.duration_days,
               o.gateway, o.status, o.ref_id,
               s.subscription_status, s.subscription_expires_at
        FROM subscription_payment_orders o
        JOIN stores s ON s.id = o.store_id
        JOIN subscription_plans p ON p.id = o.plan_id
        WHERE o.authority = $1 AND o.store_id = $2
        "#,
    )
    .bind(authority.trim())
    .bind(store_id)
    .fetch_optional(pool)
    .await?
    .ok_or(AppError::NotFound)?;

    let status: String = row.get("status");
    let sub_status: String = row.get("subscription_status");
    let cur_expires: Option<DateTime<Utc>> = row.get("subscription_expires_at");
    let duration_days: i32 = row.get("duration_days");
    let auth_str: String = row.get("authority");
    let new_expires = if status == "paid" {
        cur_expires.unwrap_or_else(Utc::now)
    } else {
        compute_stacked_expiry(&sub_status, cur_expires, duration_days, Utc::now())
    };

    Ok(CheckoutOrderResponse {
        order_id: row.get("id"),
        checkout_url: format!("/store/admin/billing/pay?authority={auth_str}"),
        authority: auth_str,
        store_id: row.get("store_id"),
        store_name_fa: row.get("store_name_fa"),
        plan_id: row.get("plan_id"),
        plan_name_fa: row.get("plan_name_fa"),
        amount_toman: row.get("amount_toman"),
        duration_days,
        gateway: row.get("gateway"),
        status,
        ref_id: row.get("ref_id"),
        current_expires_at: cur_expires,
        new_expires_at: new_expires,
    })
}

pub async fn verify_checkout_order(
    pool: &PgPool,
    config: &crate::config::AppConfig,
    redis: &RedisService,
    actor: &AuthAdmin,
    store_id: i64,
    authority: &str,
    action: &str,
) -> AppResult<CheckoutOrderResponse> {
    let auth_clean = authority.trim();
    if !matches!(action, "pay" | "cancel") {
        return Err(AppError::Validation(
            "action must be 'pay' or 'cancel'".to_string(),
        ));
    }

    // Look up order metadata before opening write transaction so external HTTP verify
    // never holds a PostgreSQL row lock while waiting on Zibal.
    let pre_row = sqlx::query(
        "SELECT id, gateway, status, amount_toman FROM subscription_payment_orders WHERE authority = $1 AND store_id = $2",
    )
    .bind(auth_clean)
    .bind(store_id)
    .fetch_optional(pool)
    .await?
    .ok_or(AppError::NotFound)?;

    let pre_status: String = pre_row.get("status");
    let pre_gateway: String = pre_row.get("gateway");
    let pre_amount_toman: i64 = pre_row.get("amount_toman");

    if pre_status == "paid" {
        return get_checkout_order(pool, store_id, auth_clean).await;
    }
    if pre_status != "pending" {
        return Err(AppError::Validation(
            "This payment order is no longer pending".to_string(),
        ));
    }

    // If action is pay, verify externally BEFORE acquiring DB write lock.
    // Security: NEVER allow local sandbox bypass when gateway is real Zibal or when
    // ZIBAL_MERCHANT is configured in production.
    let verified_ref_id = if action == "pay" {
        if pre_gateway == "zibal" {
            Some(zibal_verify_transaction(config, auth_clean, pre_amount_toman).await?)
        } else {
            if config.app_env == "prod" && !config.zibal_merchant.is_empty() {
                return Err(AppError::Forbidden);
            }
            Some(format!(
                "SBX-{}",
                &uuid::Uuid::new_v4().simple().to_string()[..10].to_uppercase()
            ))
        }
    } else {
        None
    };

    let mut tx = pool.begin().await?;

    let order_row = sqlx::query(
        r#"
        SELECT id, store_id, plan_id, amount_toman, duration_days, gateway, status, ref_id
        FROM subscription_payment_orders
        WHERE authority = $1 AND store_id = $2
        FOR UPDATE
        "#,
    )
    .bind(auth_clean)
    .bind(store_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or(AppError::NotFound)?;

    let order_status: String = order_row.get("status");
    if order_status == "paid" {
        tx.commit().await?;
        return get_checkout_order(pool, store_id, auth_clean).await;
    }

    if order_status != "pending" {
        return Err(AppError::Validation(
            "This payment order is no longer pending".to_string(),
        ));
    }

    let order_id: i64 = order_row.get("id");
    if action == "cancel" {
        sqlx::query("UPDATE subscription_payment_orders SET status = 'failed' WHERE id = $1")
            .bind(order_id)
            .execute(&mut *tx)
            .await?;
        tx.commit().await?;
        return get_checkout_order(pool, store_id, auth_clean).await;
    }

    let store_row = sqlx::query(
        "SELECT id, slug, subscription_status, subscription_starts_at, subscription_expires_at FROM stores WHERE id = $1 FOR UPDATE",
    )
    .bind(store_id)
    .fetch_one(&mut *tx)
    .await?;

    let plan_id: i64 = order_row.get("plan_id");
    let amount_toman: i64 = order_row.get("amount_toman");
    let duration_days: i32 = order_row.get("duration_days");
    let gateway: String = order_row.get("gateway");
    let slug: String = store_row.get("slug");
    let prev_status: String = store_row.get("subscription_status");
    let prev_starts: Option<DateTime<Utc>> = store_row.get("subscription_starts_at");
    let prev_expires: Option<DateTime<Utc>> = store_row.get("subscription_expires_at");

    let now = Utc::now();
    let new_expires = compute_stacked_expiry(&prev_status, prev_expires, duration_days, now);
    let new_starts = prev_starts.unwrap_or(now);
    let ref_id = verified_ref_id.ok_or_else(|| AppError::Internal("Missing ref_id".to_string()))?;
    let idem_key = format!("zibal:{auth_clean}");

    sqlx::query(
        "UPDATE subscription_payment_orders SET status = 'paid', ref_id = $1, paid_at = $2 WHERE id = $3",
    )
    .bind(&ref_id)
    .bind(now)
    .bind(order_id)
    .execute(&mut *tx)
    .await?;

    let payment_id: i64 = sqlx::query_scalar(
        r#"
        INSERT INTO subscription_payments (
            store_id, plan_id, idempotency_key, amount_toman, payment_method,
            reference_code, note, recorded_by_admin_id, paid_at, created_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
        RETURNING id
        "#,
    )
    .bind(store_id)
    .bind(plan_id)
    .bind(&idem_key)
    .bind(amount_toman)
    .bind(&gateway)
    .bind(&ref_id)
    .bind("Online subscription renewal (Sandbox)")
    .bind(actor.admin_id)
    .bind(now)
    .fetch_one(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        INSERT INTO subscription_history (
            store_id, plan_id, payment_id, idempotency_key, action, days_added,
            previous_expires_at, new_expires_at, performed_by_admin_id, note, created_at
        )
        VALUES ($1, $2, $3, $4, 'renew', $5, $6, $7, $8, $9, $10)
        "#,
    )
    .bind(store_id)
    .bind(plan_id)
    .bind(payment_id)
    .bind(&idem_key)
    .bind(duration_days)
    .bind(prev_expires)
    .bind(new_expires)
    .bind(actor.admin_id)
    .bind("Online subscription renewal")
    .bind(now)
    .execute(&mut *tx)
    .await?;

    sqlx::query(
        r#"
        UPDATE stores
        SET current_plan_id = $1,
            subscription_status = 'active',
            subscription_starts_at = $2,
            subscription_expires_at = $3,
            updated_at = $4
        WHERE id = $5
        "#,
    )
    .bind(plan_id)
    .bind(new_starts)
    .bind(new_expires)
    .bind(now)
    .bind(store_id)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    redis
        .invalidate_prefix(&format!("store:public:{slug}"))
        .await;

    activity::log_action(
        pool,
        Some(actor.admin_id),
        "online_subscription_renew",
        "store",
        &store_id.to_string(),
        "success",
        &format!("Renewed store {store_id} (+{duration_days}d, ref={ref_id})"),
    )
    .await;

    get_checkout_order(pool, store_id, auth_clean).await
}
