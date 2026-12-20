# Conceptual Data Model Specification

> **Note:** This document describes the **conceptual data model** only (entities, attributes, relationships, and domain constraints). Physical database engines, ORMs, SQL DDL, and column types are intentionally excluded.

---

## 1. Conceptual Entity-Relationship Diagram

```mermaid
erDiagram
    GAME ||--o{ GAME_PLATFORM : "supports"
    PLATFORM ||--o{ GAME_PLATFORM : "assigned_to"

    GAME ||--o{ GAME_CATEGORY : "belongs_to"
    CATEGORY ||--o{ GAME_CATEGORY : "contains"

    AGE_RATING ||--o{ GAME : "rates"

    GAME ||--o{ GAME_GAME_MODE : "has_mode"
    GAME_MODE ||--o{ GAME_GAME_MODE : "assigned_to"

    GAME ||--o{ MEDIA_ITEM : "has_gallery_media"
    GAME ||--o{ GAME_LIKE : "liked_by"
    GUEST_SESSION ||--o{ GAME_LIKE : "likes"

    ROLE ||--o{ ADMINISTRATOR : "assigned"
    ADMINISTRATOR ||--o{ ADMIN_ACTIVITY_LOG : "performs"
```

---

## 2. Core Entities

### 2.1 `Game`
Represents a PlayStation game entry in the catalog.

| Attribute | Conceptual Type | Required | Constraints / Notes |
| :--- | :--- | :--- | :--- |
| `id` | Identifier | Yes | Unique primary identifier. |
| `title` | String | Yes | Game title. *(Bilingual title/description scope in [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md).)* |
| `slug` | String | Yes | Unique, URL-safe, lowercase. |
| `description` | Text | No / Recommended | Full game description. |
| `ps4_cover_image` | Media Reference / Path | Conditional | Required if `ps5_cover_image` is absent (`BR-001`). |
| `ps5_cover_image` | Media Reference / Path | Conditional | Required if `ps4_cover_image` is absent (`BR-001`). |
| `age_rating_id` | Reference -> `AgeRating` | Conditional | Required for publication (or optional in draft). |
| `release_date` | Date | No | Official release date. |
| `publication_status` | Enum (`Draft`, `Published`) | Yes | Defaults to `Draft`. |
| `is_featured` | Boolean | Yes | Defaults to `false`. |
| `created_at` | Timestamp | Yes | System-managed. |
| `updated_at` | Timestamp | Yes | System-managed. |

### 2.2 `Platform`
Represents supported PlayStation platforms (initially `PS4` and `PS5`).

| Attribute | Conceptual Type | Required | Constraints / Notes |
| :--- | :--- | :--- | :--- |
| `id` | Identifier | Yes | Unique primary identifier. |
| `code` | String | Yes | Unique code (e.g., `ps4`, `ps5`). |
| `name` | String | Yes | Display name (e.g., `PlayStation 4`, `PlayStation 5`). |
| `is_active` | Boolean | Yes | Defaults to `true`. |
| `display_order` | Integer | Yes | Controls UI sort order. |

### 2.3 `Category`
Represents a game genre/category with mandatory Persian and English localization.

| Attribute | Conceptual Type | Required | Constraints / Notes |
| :--- | :--- | :--- | :--- |
| `id` | Identifier | Yes | Unique primary identifier. |
| `slug` | String | Yes | Unique, URL-safe, lowercase. |
| `image` | Media Reference / Path | No / Conditional | Category thumbnail/banner image. |
| `is_active` | Boolean | Yes | Defaults to `true`. |
| `display_order` | Integer | Yes | Controls UI sort order. |
| `created_at` | Timestamp | Yes | System-managed. |
| `updated_at` | Timestamp | Yes | System-managed. |

> **Multilingual Representation:** To support Persian (`fa`), English (`en`), and future languages (`FR-LANG-004`), category names and descriptions (`name`, `description`) MUST be stored in a localized structure (e.g., a `CategoryTranslation` entity keyed by `(category_id, language_code)` with mandatory entries for `fa` and `en`).

### 2.4 `AgeRating`
Represents configurable age rating classifications (e.g., `PEGI 3`, `PEGI 7`, `PEGI 12`, `PEGI 16`, `PEGI 18`).

| Attribute | Conceptual Type | Required | Constraints / Notes |
| :--- | :--- | :--- | :--- |
| `id` | Identifier | Yes | Unique primary identifier. |
| `code` | String | Yes | Unique code (e.g., `pegi-18`). |
| `label` | String | Yes | Display label (e.g., `PEGI 18`). |
| `minimum_age` | Integer | No | Numeric age threshold for sorting/filtering. |
| `is_active` | Boolean | Yes | Defaults to `true`. |
| `display_order` | Integer | Yes | Controls UI sort order. |

### 2.5 `GameMode`
Represents configurable play modes (e.g., `Single Player`, `Multiplayer`, `Co-op`, `Online Co-op`, `Local Co-op`, `Split Screen`, `Online Multiplayer`, `Local Multiplayer`).

| Attribute | Conceptual Type | Required | Constraints / Notes |
| :--- | :--- | :--- | :--- |
| `id` | Identifier | Yes | Unique primary identifier. |
| `code` | String | Yes | Unique identifier/slug. |
| `is_active` | Boolean | Yes | Defaults to `true`. |
| `display_order` | Integer | Yes | Controls UI sort order. |

> **Multilingual Representation:** Localized display names (`name`) are stored per language code (`fa`, `en`, and future languages) via a `GameModeTranslation` structure.

### 2.6 `MediaItem`
Represents an image or video item in a game's gallery.

| Attribute | Conceptual Type | Required | Constraints / Notes |
| :--- | :--- | :--- | :--- |
| `id` | Identifier | Yes | Unique primary identifier. |
| `game_id` | Reference -> `Game` | Yes | Parent game. |
| `media_type` | Enum (`IMAGE`, `VIDEO`) | Yes | Distinguishes image gallery vs video gallery. |
| `source_type` | Enum (`UPLOADED_FILE`, `EXTERNAL_URL`) | Yes | Images use `UPLOADED_FILE`; videos may use either. |
| `file_path` | String | Conditional | Required when `source_type = UPLOADED_FILE`. |
| `external_url` | String (URL) | Conditional | Required when `source_type = EXTERNAL_URL`. |
| `thumbnail_path` | String | No | Optional/generated preview image for videos or large images. |
| `title` | String | No | Optional caption or video title. |
| `alt_text` | String | No | Accessibility alt text for images. |
| `mime_type` | String | Conditional | Recorded for uploaded files. |
| `file_size_bytes` | Integer | Conditional | Recorded for uploaded files. |
| `display_order` | Integer | Yes | Controls gallery order within `(game_id, media_type)`. |
| `created_at` | Timestamp | Yes | System-managed. |

### 2.7 `GuestSession`
Represents an anonymous public visitor session.

| Attribute | Conceptual Type | Required | Constraints / Notes |
| :--- | :--- | :--- | :--- |
| `id` | Identifier | Yes | Internal identifier. |
| `session_token` | String | Yes | Unique, cryptographically random opaque token. |
| `created_at` | Timestamp | Yes | Session creation time. |
| `last_active_at` | Timestamp | Yes | Updated on visitor interaction. |
| `expires_at` | Timestamp | Conditional | Expiration timestamp if TTL is enforced. |

### 2.8 `GameLike`
Associative entity linking a `GuestSession` to a liked `Game`.

| Attribute | Conceptual Type | Required | Constraints / Notes |
| :--- | :--- | :--- | :--- |
| `id` | Identifier | Yes | Unique identifier (or composite key). |
| `guest_session_id` | Reference -> `GuestSession` | Yes | |
| `game_id` | Reference -> `Game` | Yes | |
| `created_at` | Timestamp | Yes | When the like was added. |

- **Uniqueness Constraint:** `(guest_session_id, game_id)` MUST be unique (`BR-005`).

### 2.9 `Administrator` & `Role`
Represents CMS users and their access roles.

| Entity | Key Attributes | Constraints / Notes |
| :--- | :--- | :--- |
| **`Role`** | `id`, `code` (`super_admin`, `admin`), `name` | Initial roles: `Super Admin`, `Admin`. |
| **`Administrator`** | `id`, `username` (unique), `password_hash`, `role_id`, `is_active`, `last_login_at`, `created_at`, `updated_at` | `username` MUST be unique; `password_hash` stores salted one-way hash only. |

### 2.10 Supporting / Extensible Entities

- **`Language`**: `code` (e.g., `fa`, `en`), `name`, `native_name`, `direction` (`rtl`, `ltr`), `is_active`, `is_default`. Supports future language expansion (`FR-LANG-004`).
- **`WebsiteSetting`** *(Recommended)*: Key-value or structured configuration for site-wide settings.
- **`AdminActivityLog`** *(Recommended)*: `id`, `administrator_id`, `action`, `entity_type`, `entity_id`, `details`, `created_at`.

---

## 3. Relationship & Constraint Summary

1. **Game <-> Platform:** Many-to-Many (`GamePlatform`). A game MUST have at least one platform (`PS4`, `PS5`, or both).
2. **Game <-> Category:** Many-to-Many (`GameCategory`). A game can belong to multiple categories.
3. **Game <-> GameMode:** Many-to-Many (`GameGameMode`). A game can support multiple game modes.
4. **Game -> AgeRating:** Many-to-One. Deleting an `AgeRating` referenced by games MUST be blocked.
5. **Game -> MediaItem:** One-to-Many. Deleting a `Game` cascades or cleans up its associated `MediaItem` records and stored files.
6. **GuestSession <-> Game (via `GameLike`):** Many-to-Many with uniqueness on `(guest_session_id, game_id)`.

---

## 4. Preferred Persistence & Caching Strategy (Not Finalized)

To align with the primary goal of minimizing RAM, CPU, disk usage, and running services:

### 4.1 Preferred Database: SQLite
- **Primary Source of Truth:** SQLite is the preferred database for the expected lightweight catalog workload.
- **Concurrency & Transaction Discipline:**
  - Evaluate enabling **WAL (Write-Ahead Logging)** mode to allow concurrent reads alongside writes.
  - Keep database connection pools limited and write transactions short to respect SQLite's single-writer concurrency model and handle write contention cleanly.
- **Query Optimization:** Use targeted database indexes on slug, publication status, featured status, release date, and taxonomy join tables to keep server-side search and filtering fast.
- **Externalized Media:** Binary media files (images and videos) MUST NOT be stored inside SQLite; the database stores metadata and file path/URL references only.
- **Access Library:** `SQLx` vs `rusqlite` remains under evaluation (see [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)).

### 4.2 Bounded In-Memory Caching
- **No Redis Initially:** A separate Redis service is not planned for the initial architecture.
- **Target Data:** Use bounded in-memory caching for frequently accessed, rarely changed data (`Category`, `Platform`, `AgeRating`, `GameMode`, and `WebsiteSetting`).
- **Safety Bounds:** Any in-memory cache MUST enforce **TTL (expiration policies)**, **maximum memory/entry limits**, and cache invalidation on admin updates.
