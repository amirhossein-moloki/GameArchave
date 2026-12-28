# PostgreSQL Database Specification

All tables use strict PostgreSQL types: `BIGSERIAL PRIMARY KEY`, `BIGINT` foreign keys, `BOOLEAN` (`TRUE`/`FALSE`), and `TIMESTAMPTZ` (plus `DATE` for `release_date`).

---

## 1. Entity-Relationship Overview

```mermaid
erDiagram
    SUBSCRIPTION_PLANS ||--o{ STORES : "current_plan"
    STORES ||--o| STORE_CUSTOMIZATIONS : "has_theme"
    STORES ||--o{ STORE_GAMES : "enables"
    GAMES ||--o{ STORE_GAMES : "available_in"
    STORES ||--o{ SUBSCRIPTION_PAYMENTS : "pays"
    STORES ||--o{ SUBSCRIPTION_HISTORY : "tracks"
    STORES ||--o{ CUSTOM_DESIGN_REQUESTS : "requests"
    STORES ||--o{ ADMINISTRATORS : "owned_by"
    ADMINISTRATORS ||--o{ PASSWORD_RESET_OTPS : "resets"
    STORES ||--o{ GAME_LIKES : "scoped_to"
    GUEST_SESSIONS ||--o{ GAME_LIKES : "selects"
    GAMES ||--o{ GAME_LIKES : "selected_in"
```

---

## 2. Core & Multi-Tenant Tables

### 2.1 Master Catalog Tables (`0001_initial_schema.sql`)
- `languages` (`code PK`, `name`, `native_name`, `direction`, `is_active`, `is_default`)
- `platforms` (`id BIGSERIAL PK`, `code UNIQUE`, `name`, `is_active BOOLEAN`, `display_order`, `created_at`, `updated_at`)
- `categories` (`id BIGSERIAL PK`, `slug UNIQUE`, `image_path`, `is_active BOOLEAN`, `display_order`, timestamps) + `category_translations` (`category_id`, `language_code`, `name`, `description`)
- `age_ratings` (`id BIGSERIAL PK`, `code UNIQUE`, `label`, `minimum_age`, `is_active BOOLEAN`, `display_order`)
- `game_modes` (`id BIGSERIAL PK`, `code UNIQUE`, `is_active BOOLEAN`, `display_order`) + `game_mode_translations`
- `companies` (`0004_companies.sql`: `id BIGSERIAL PK`, `slug UNIQUE`, `name_fa`, `name_en`, `description_fa`, `description_en`, `banner_path`, `logo_path`, `is_active BOOLEAN`, `display_order`, timestamps)
- `games` (`id BIGSERIAL PK`, `slug UNIQUE`, `ps4_cover_path`, `ps5_cover_path`, `age_rating_id BIGINT`, `company_id BIGINT REFERENCES companies(id)`, `release_date DATE`, `status`, `is_featured BOOLEAN`, timestamps) + `game_translations`
- `game_platforms`, `game_categories`, `game_game_modes` (many-to-many join tables with `BIGINT` FKs)
- `media_items` (`id BIGSERIAL PK`, `game_id BIGINT`, `media_type`, `source_type`, `file_path`, `external_url`, `embed_provider`, `embed_id`, `thumbnail_path`, `title`, `alt_text`, `mime_type`, `file_size_bytes BIGINT`, `display_order`, `created_at TIMESTAMPTZ`)

### 2.2 Stores, Billing & Subscriptions (`0003_multi_tenant_stores.sql`)
- **`subscription_plans`**: `id BIGSERIAL PK`, `code UNIQUE`, `name_fa`, `name_en`, `duration_days INTEGER`, `price_toman BIGINT`, `is_active BOOLEAN`, `customization_tier`, `allow_theme_colors BOOLEAN`, `allow_custom_banner BOOLEAN`, `allow_section_layout BOOLEAN`, `allow_custom_design_request BOOLEAN`, `created_at TIMESTAMPTZ`.
- **`stores`**: `id BIGSERIAL PK`, `slug UNIQUE`, `name_fa`, `name_en`, `logo_path`, `is_active BOOLEAN`, `current_plan_id BIGINT`, `subscription_status` (`'active' | 'expired' | 'suspended'`), `subscription_starts_at TIMESTAMPTZ`, `subscription_expires_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
- **`subscription_payments`**: `id BIGSERIAL PK`, `store_id BIGINT`, `plan_id BIGINT`, `idempotency_key TEXT UNIQUE`, `amount_toman BIGINT`, `payment_method`, `reference_code`, `note`, `recorded_by_admin_id BIGINT`, `paid_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`.
- **`subscription_history`**: `id BIGSERIAL PK`, `store_id BIGINT`, `plan_id BIGINT`, `payment_id BIGINT`, `idempotency_key TEXT UNIQUE`, `action`, `days_added INTEGER`, `previous_expires_at TIMESTAMPTZ`, `new_expires_at TIMESTAMPTZ`, `performed_by_admin_id BIGINT`, `note`, `created_at TIMESTAMPTZ`.

### 2.3 Store Games, Customizations & Requests
- **`store_games`**: `store_id BIGINT`, `game_id BIGINT`, `is_available BOOLEAN DEFAULT FALSE`, `has_ps4 BOOLEAN DEFAULT FALSE`, `has_ps5 BOOLEAN DEFAULT FALSE`, `updated_at TIMESTAMPTZ`, `PRIMARY KEY (store_id, game_id)`, `CHECK (NOT is_available OR has_ps4 OR has_ps5)`.
- **`store_customizations`**: `store_id BIGINT PK`, `theme_preset`, `primary_color`, `accent_color`, `hero_title_fa`, `hero_title_en`, `hero_subtitle_fa`, `hero_subtitle_en`, `hero_banner_path`, `section_config JSONB`, `social_links JSONB`, `updated_at TIMESTAMPTZ`.
- **`custom_design_requests`**: `id BIGSERIAL PK`, `store_id BIGINT`, `requested_by_admin_id BIGINT`, `title`, `description`, `reference_url`, `requested_sections JSONB`, `status`, `admin_note`, `reviewed_by_admin_id BIGINT`, `reviewed_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
- **`store_requests`**: `id BIGSERIAL PK`, `store_name`, `owner_name`, `phone`, `email`, `city`, `note`, `status`, `reviewed_by_admin_id BIGINT`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.

### 2.4 Auth, OTP & Guest Sessions
- **`roles`**: `super_admin`, `admin`, `store_owner`.
- **`administrators`**: `id BIGSERIAL PK`, `username UNIQUE`, `email TEXT UNIQUE`, `password_hash`, `role_id BIGINT`, `store_id BIGINT NULL`, `is_active BOOLEAN`, `last_login_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`.
- **`admin_sessions`**: `id BIGSERIAL PK`, `admin_id BIGINT`, `token_hash UNIQUE`, `csrf_token`, `created_at TIMESTAMPTZ`, `last_active_at TIMESTAMPTZ`, `expires_at TIMESTAMPTZ`.
- **`password_reset_otps`**: `id BIGSERIAL PK`, `administrator_id BIGINT`, `email`, `otp_hmac`, `attempts INTEGER DEFAULT 0`, `expires_at TIMESTAMPTZ`, `used_at TIMESTAMPTZ`, `created_at TIMESTAMPTZ`.
- **`guest_sessions`**: `id BIGSERIAL PK`, `token_hash UNIQUE`, `created_at TIMESTAMPTZ`, `last_active_at TIMESTAMPTZ`, `expires_at TIMESTAMPTZ`.
- **`game_likes`**: `guest_session_id BIGINT`, `store_id BIGINT`, `game_id BIGINT`, `created_at TIMESTAMPTZ`, `PRIMARY KEY (guest_session_id, store_id, game_id)`.
- **`admin_activity_logs`**: Immutable append-only audit log (`id BIGSERIAL PK`, `administrator_id BIGINT`, `action`, `entity_type`, `entity_id`, `result`, `summary`, `created_at TIMESTAMPTZ`).
