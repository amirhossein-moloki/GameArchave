use std::collections::HashMap;

use sqlx::{Row, SqlitePool};

use crate::auth::{now_sqlite, AuthAdmin};
use crate::cache::TtlCache;
use crate::error::{AppError, AppResult};
use crate::models::WebsiteSettings;
use crate::services::activity;

const SETTINGS_CACHE_KEY: &str = "settings:all";

pub async fn get_settings(pool: &SqlitePool, cache: &TtlCache) -> AppResult<WebsiteSettings> {
    if let Some(cached) = cache.get::<WebsiteSettings>(SETTINGS_CACHE_KEY).await {
        return Ok((*cached).clone());
    }

    let rows = sqlx::query("SELECT key, value FROM website_settings")
        .fetch_all(pool)
        .await?;

    let mut map: HashMap<String, String> = HashMap::with_capacity(rows.len());
    for row in rows {
        map.insert(row.get("key"), row.get("value"));
    }

    let settings = WebsiteSettings {
        site_name_fa: map.remove("site_name_fa").unwrap_or_default(),
        site_name_en: map.remove("site_name_en").unwrap_or_default(),
        site_description_fa: map.remove("site_description_fa").unwrap_or_default(),
        site_description_en: map.remove("site_description_en").unwrap_or_default(),
        logo_path: map.remove("logo_path").unwrap_or_default(),
        favicon_path: map.remove("favicon_path").unwrap_or_default(),
        games_per_page: map
            .get("games_per_page")
            .and_then(|v| v.parse().ok())
            .unwrap_or(12)
            .clamp(1, 60),
        featured_limit: map
            .get("featured_limit")
            .and_then(|v| v.parse().ok())
            .unwrap_or(6)
            .clamp(1, 30),
        default_language: map
            .remove("default_language")
            .filter(|v| v == "fa" || v == "en")
            .unwrap_or_else(|| "fa".to_string()),
        maintenance_mode: map
            .get("maintenance_mode")
            .map(|v| v == "true" || v == "1")
            .unwrap_or(false),
    };

    cache.set(SETTINGS_CACHE_KEY, settings.clone()).await;
    Ok(settings)
}

/// Updates website settings. Sensitive settings (`default_language`, `maintenance_mode`) require Super Admin.
pub async fn update_settings(
    pool: &SqlitePool,
    cache: &TtlCache,
    actor: &AuthAdmin,
    updates: &[(String, String)],
) -> AppResult<()> {
    let rows = sqlx::query("SELECT key, is_sensitive FROM website_settings")
        .fetch_all(pool)
        .await?;
    let mut sensitivity: HashMap<String, bool> = HashMap::new();
    for r in rows {
        sensitivity.insert(r.get("key"), r.get::<i64, _>("is_sensitive") == 1);
    }

    for (key, value) in updates {
        let Some(&is_sensitive) = sensitivity.get(key) else {
            return Err(AppError::Validation(format!("Unknown setting key: {key}")));
        };
        if is_sensitive && !actor.is_super_admin() {
            return Err(AppError::Forbidden);
        }
        if key == "default_language" && value != "fa" && value != "en" {
            return Err(AppError::Validation(
                "default_language must be 'fa' or 'en'".to_string(),
            ));
        }
        if key == "games_per_page" || key == "featured_limit" {
            let num: i64 = value.parse().map_err(|_| {
                AppError::Validation(format!("{key} must be a valid positive integer"))
            })?;
            if !(1..=60).contains(&num) {
                return Err(AppError::Validation(format!(
                    "{key} must be between 1 and 60"
                )));
            }
        }
    }

    let now = now_sqlite();
    let mut tx = pool.begin().await?;
    for (key, value) in updates {
        sqlx::query("UPDATE website_settings SET value = ?, updated_at = ? WHERE key = ?")
            .bind(value)
            .bind(&now)
            .bind(key)
            .execute(&mut *tx)
            .await?;
    }
    tx.commit().await?;

    cache.invalidate_prefix("settings:").await;

    let keys_summary: Vec<&str> = updates.iter().map(|(k, _)| k.as_str()).collect();
    activity::log_action(
        pool,
        Some(actor.admin_id),
        "update_settings",
        "website_settings",
        "global",
        "success",
        &format!("Updated settings: {}", keys_summary.join(", ")),
    )
    .await;

    Ok(())
}
