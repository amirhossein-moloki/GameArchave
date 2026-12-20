# Project Specification (SRS & PRD)

## 1. Document Conventions

- **Mandatory Requirements** use the keyword **MUST** or **SHALL** and are assigned unique IDs (e.g., `FR-GAME-001`, `NFR-SEC-001`).
- **Recommendations** are explicitly labeled **[Recommendation]** and represent suggested best practices pending stakeholder confirmation (see [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)).
- **Business Rules (`BR-*`)** define domain invariants that hold true regardless of UI or implementation.
- **Validation Rules (`VR-*`)** define input and state constraints enforced by the system.

---

## 2. Functional Requirements

### 2.1 Public Website (`FR-PUB`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-PUB-001` | The public website MUST allow visitors to browse all published games without registration or login. | Mandatory |
| `FR-PUB-002` | The public website MUST NOT display draft, unpublished, or archived games to visitors. | Mandatory |
| `FR-PUB-003` | The public website MUST provide a keyword search capability allowing visitors to search published games by title (and optionally description). | Mandatory |
| `FR-PUB-004` | The public website MUST allow visitors to filter published games by Platform (PS4, PS5), Category, Age Rating, and Game Mode. | Mandatory |
| `FR-PUB-005` | The public website MUST support combining search queries and multiple filters simultaneously. | Mandatory |
| `FR-PUB-006` | The public website MUST highlight or surface games marked as `Featured` (e.g., on the home page or catalog top section). | Mandatory |
| `FR-PUB-007` | The public website MUST provide a dedicated Game Detail page for each published game, accessible via its unique slug. | Mandatory |
| `FR-PUB-008` | The Game Detail page MUST display title, description, cover image(s) (PS4 and/or PS5), supported platforms, assigned categories, age rating, supported game modes, release date, image gallery, video gallery, and like status/action. | Mandatory |
| `FR-PUB-009` | The public website MUST allow visitors to open and navigate a game's image gallery. | Mandatory |
| `FR-PUB-010` | The public website MUST allow visitors to play or view videos in a game's video gallery (both uploaded video files and external video links). | Mandatory |
| `FR-PUB-011` | The public website MUST allow visitors to like a game and remove a like from a game. | Mandatory |
| `FR-PUB-012` | The public website MUST provide a Favorites view where visitors can see all games they have liked in their current anonymous guest session. | Mandatory |
| `FR-PUB-013` | The public website MUST allow visitors to switch between supported languages (Persian and English) at any time. | Mandatory |
| `FR-PUB-014` | **[Recommendation]** The public website should support pagination or incremental loading for large game catalogs and sorting options (e.g., release date, title, featured). | Recommended |

### 2.2 Game Management (`FR-GAME`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-GAME-001` | Each game MUST support: Title, Slug, Description, PS4 Cover Image, PS5 Cover Image, Platforms, Categories, Age Rating, Game Modes, Image Gallery, Video Gallery, Release Date, Publication Status, and Featured Status. | Mandatory |
| `FR-GAME-002` | A game MUST have at least one cover image: a PS4 cover image, a PS5 cover image, or both. | Mandatory |
| `FR-GAME-003` | A game MUST support at least one platform: PS4, PS5, or both. | Mandatory |
| `FR-GAME-004` | A game MUST be assignable to one or more categories (many-to-many). | Mandatory |
| `FR-GAME-005` | A game MUST be assignable to multiple game modes (many-to-many). | Mandatory |
| `FR-GAME-006` | A game MUST support associating an age rating from the configured age ratings list. | Mandatory |
| `FR-GAME-007` | A game MUST have a unique URL-friendly slug. | Mandatory |
| `FR-GAME-008` | A game MUST support publication statuses (at minimum `Draft` and `Published`). | Mandatory |
| `FR-GAME-009` | A game MUST support a boolean `Featured` status toggle. | Mandatory |
| `FR-GAME-010` | Each game MUST support attaching multiple gallery images and multiple gallery videos in a defined display order. | Mandatory |

### 2.3 Category Management (`FR-CAT`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-CAT-001` | Each category MUST support: Persian Name, English Name, Persian Description, English Description, Slug, Image, Active Status, and Display Order. | Mandatory |
| `FR-CAT-002` | Administrators MUST be able to create, edit, reorder, activate, and deactivate categories. | Mandatory |
| `FR-CAT-003` | Deactivated categories MUST NOT appear as active browsing/filtering options on the public website, while preserving existing historical associations in the CMS. | Mandatory |
| `FR-CAT-004` | Category slugs MUST be unique across all categories. | Mandatory |

### 2.4 Platform Management (`FR-PLAT`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-PLAT-001` | The system MUST support PlayStation 4 (PS4) and PlayStation 5 (PS5) as core platforms. | Mandatory |
| `FR-PLAT-002` | Administrators MUST be able to manage platform records (e.g., display names, identifiers, active status, ordering) through the Admin Panel. | Mandatory |

### 2.5 Age Rating Management (`FR-AGE`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-AGE-001` | Age ratings MUST be configurable by administrators. | Mandatory |
| `FR-AGE-002` | The system MUST support initial seed/example ratings: `PEGI 3`, `PEGI 7`, `PEGI 12`, `PEGI 16`, and `PEGI 18`. | Mandatory |
| `FR-AGE-003` | Administrators MUST be able to create, edit, and deactivate/delete age ratings (subject to referential integrity rules). | Mandatory |

### 2.6 Game Mode Management (`FR-MODE`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-MODE-001` | Game modes MUST be configurable by administrators. | Mandatory |
| `FR-MODE-002` | The system MUST support initial seed/example modes: `Single Player`, `Multiplayer`, `Co-op`, `Online Co-op`, `Local Co-op`, `Split Screen`, `Online Multiplayer`, and `Local Multiplayer`. | Mandatory |
| `FR-MODE-003` | Administrators MUST be able to create, edit, and deactivate/delete game modes. | Mandatory |

### 2.7 Media Management (`FR-MEDIA`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-MEDIA-001` | Administrators MUST be able to upload images for game covers (PS4/PS5), game galleries, and category images. | Mandatory |
| `FR-MEDIA-002` | Each game MUST support multiple gallery images and multiple videos. | Mandatory |
| `FR-MEDIA-003` | Game videos MUST support two sources: (1) direct video file upload by administrators, and (2) external video URLs provided by administrators. | Mandatory |
| `FR-MEDIA-004` | Administrators MUST be able to reorder media items within a game's image and video galleries and remove media items. | Mandatory |
| `FR-MEDIA-005` | Full media rules are specified in [MEDIA_MANAGEMENT_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/MEDIA_MANAGEMENT_SPECIFICATION.md). | Mandatory |

### 2.8 Guest Sessions, Likes & Favorites (`FR-SESS`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-SESS-001` | Visitors MUST NOT be required to create an account or log in to use any public feature. | Mandatory |
| `FR-SESS-002` | The system MUST assign an anonymous guest session identifier to visitors to track their liked games. | Mandatory |
| `FR-SESS-003` | A visitor MUST be able to like a published game once per guest session (idempotent or toggleable). | Mandatory |
| `FR-SESS-004` | A visitor MUST be able to remove a like from a previously liked game. | Mandatory |
| `FR-SESS-005` | The Favorites page MUST list all published games currently liked by the visitor's active guest session. | Mandatory |
| `FR-SESS-006` | If a liked game is later unpublished by an administrator, it MUST NOT appear in the visitor's public Favorites view while unpublished. | Mandatory |

### 2.9 Multilingual Support (`FR-LANG`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-LANG-001` | The system MUST support **Persian (`fa`)** and **English (`en`)** languages. | Mandatory |
| `FR-LANG-002` | The UI MUST adapt layout direction: **RTL** for Persian and **LTR** for English. | Mandatory |
| `FR-LANG-003` | The category system MUST store and display both Persian and English names and descriptions. | Mandatory |
| `FR-LANG-004` | The architecture MUST allow adding future languages without requiring fundamental structural redesign. | Mandatory |
| `FR-LANG-005` | Full localization rules are specified in [MULTILINGUAL_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/MULTILINGUAL_SPECIFICATION.md). | Mandatory |

### 2.10 Admin Panel (`FR-ADM`)

| ID | Requirement | Priority |
| :--- | :--- | :--- |
| `FR-ADM-001` | Administrators MUST authenticate using a username and password. | Mandatory |
| `FR-ADM-002` | The system MUST support multiple administrator accounts simultaneously. | Mandatory |
| `FR-ADM-003` | The system MUST support role-based access control with initial roles: `Super Admin` and `Admin`. | Mandatory |
| `FR-ADM-004` | Full admin panel requirements are specified in [ADMIN_PANEL_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/ADMIN_PANEL_SPECIFICATION.md). | Mandatory |

---

## 3. Non-Functional Requirements

| ID | Category | Requirement | Priority |
| :--- | :--- | :--- | :--- |
| `NFR-SEC-001` | Security | All admin passwords MUST be stored using a strong, salted, one-way cryptographic hashing algorithm. | Mandatory |
| `NFR-SEC-002` | Security | All administrative actions MUST enforce authentication and role-based authorization on the server side. | Mandatory |
| `NFR-SEC-003` | Security | Uploaded files MUST be validated by type, size, and content signature before acceptance. | Mandatory |
| `NFR-SEC-004` | Security | Guest session tokens MUST be cryptographically random, opaque, and contain no personally identifiable information (PII). | Mandatory |
| `NFR-USAB-001` | Usability | Both public website and admin panel MUST be responsive across desktop, tablet, and mobile viewports. | Mandatory |
| `NFR-USAB-002` | Usability | RTL (Persian) and LTR (English) layouts MUST render cleanly without overlapping text, broken icons, or clipped media. | Mandatory |
| `NFR-PERF-001` | Performance | **[Recommendation]** Public catalog pages should load within acceptable web latency thresholds using optimized images/thumbnails, indexed SQL queries, and bounded in-memory caching. | Recommended |
| `NFR-INFRA-001` | Resource Efficiency | The system MUST minimize RAM, CPU, and disk usage, avoiding unnecessary runtime dependencies and background services. | Mandatory |
| `NFR-INFRA-002` | Operational Simplicity | The system SHOULD run as a single monolithic service with minimal deployment and maintenance complexity (no separate Redis or Nginx required initially). | Recommended |
| `NFR-INFRA-003` | Transport Security | Public deployments MUST use HTTPS; the application MUST remain compatible with running behind a reverse proxy (e.g., Caddy) or serving HTTPS directly. | Mandatory |
| `NFR-MAINT-001` | Maintainability | The data model and localization layer MUST be modular to support adding new languages, platforms, age ratings, and game modes via configuration/data rather than code rewrites. | Mandatory |
| `NFR-REL-001` | Reliability | Referential integrity MUST prevent orphaned media references or broken game-taxonomy relationships. | Mandatory |

---

## 3.1 Preferred Architectural & Rendering Strategy (Not Finalized)

The following architectural direction is currently preferred to satisfy `NFR-INFRA-001` and `NFR-INFRA-002` (final library/deployment choices remain open in [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)):

- **Monolithic Rust Application:** One integrated Rust service (Axum + Tokio) serving both the public website and the admin panel via its built-in HTTP server.
- **Server-Side Rendering (SSR):** Public pages and the admin panel primarily use server-generated HTML (Askama templates), avoiding heavy SPA architectures or frontend frameworks.
- **Minimal Vanilla JavaScript:** Used only where client-side interaction is necessary (e.g., like/unlike actions, image galleries, interactive menus, small async operations).
- **URL-Driven Search & Filtering:** Search and catalog filters should use URL query parameters and server-side processing for shareability, simplicity, and low client overhead.
- **Database & Caching:** SQLite as the primary source of truth (evaluating WAL mode, limited connections, short write transactions, and `SQLx` vs `rusqlite`), paired with bounded in-memory caching (with TTL and memory limits) for frequently read, rarely changed taxonomies (categories, platforms, age ratings, game modes).
- **Externalized Media Storage:** Images and videos stored on the local filesystem outside SQLite; SQLite stores metadata and file references only.

---

## 4. Business Rules (`BR`)

| ID | Rule |
| :--- | :--- |
| `BR-001` | **Cover Image Rule:** A game MUST have at least one cover image (PS4 cover image OR PS5 cover image). Both may be provided if the game supports both platforms. |
| `BR-002` | **Platform-Cover Alignment:** **[Recommendation]** If a game supports only PS4, a PS4 cover should be provided; if only PS5, a PS5 cover should be provided. (See [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md) for strictness.) |
| `BR-003` | **Publication Gate:** A game CANNOT be transitioned to `Published` status unless all mandatory fields (Title, Slug, at least one Platform, at least one Cover Image) are valid. |
| `BR-004` | **Public Visibility:** Only games with `Publication Status = Published` are visible in public catalog listings, search results, filters, detail pages, and visitor favorites. |
| `BR-005` | **Unique Like per Session:** A single guest session can have at most one active like record per game. |
| `BR-006` | **Dual Video Source:** Each video entry in a game's video gallery MUST be either an uploaded video file OR an external video URL, never neither and never both simultaneously for the same single media item. |
| `BR-007` | **Active Category Filtering:** Deactivating a category hides it from public navigation and filter menus without deleting the category or breaking existing game records in the Admin Panel. |
| `BR-008` | **Super Admin Safeguard:** The system MUST prevent the last remaining active `Super Admin` from being deleted or demoted to `Admin`. |

---

## 5. Validation Rules (`VR`)

| ID | Target | Rule |
| :--- | :--- | :--- |
| `VR-001` | Game Slug / Category Slug | Must be non-empty, lowercase, URL-safe (e.g., alphanumeric and hyphens), and unique within its entity type. |
| `VR-002` | Game Title & Description | Title must be non-empty and within defined length bounds. Description must be sanitized against XSS if rich text/HTML is permitted. |
| `VR-003` | Game Cover Images | At least one of `ps4_cover_image` or `ps5_cover_image` must be present before saving/publishing (exact draft vs publish timing noted in Open Questions). |
| `VR-004` | Game Platforms | At least one platform (`PS4` or `PS5`) must be selected. |
| `VR-005` | Category Translations | Persian Name and English Name are required; Persian Description and English Description must be supported (requiredness of descriptions on creation is noted in Open Questions). |
| `VR-006` | External Video URL | Must be a valid `http://` or `https://` URL; unsafe schemes (`javascript:`, `data:`, `file:`) MUST be rejected. |
| `VR-007` | Uploaded Media Files | Must pass allowed MIME type, file extension, and maximum file size checks (exact limits in [MEDIA_MANAGEMENT_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/MEDIA_MANAGEMENT_SPECIFICATION.md) and [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)). |
| `VR-008` | Admin Username | Must be unique, non-empty, and conform to allowed character rules. |
| `VR-009` | Admin Password | Must meet minimum length and complexity rules defined in [SECURITY_REQUIREMENTS.md](file:///home/amir/github-projects/PhonePro/SECURITY_REQUIREMENTS.md). |

---

## 6. Feature Dependencies

```mermaid
flowchart LR
    Lang["Multilingual Layer (fa / en)"] --> Cat["Categories"]
    Lang --> Modes["Game Modes"]
    Lang --> Pub["Public Website"]

    Cat --> Game["Games"]
    Plat["Platforms (PS4 / PS5)"] --> Game
    Age["Age Ratings"] --> Game
    Modes --> Game
    Media["Media Management"] --> Game

    Game --> Pub
    Guest["Guest Session"] --> Likes["Likes & Favorites"]
    Game --> Likes
    Likes --> Pub

    Auth["Admin Auth & RBAC"] --> AdminPanel["Admin Panel"]
    AdminPanel --> Game
    AdminPanel --> Cat
    AdminPanel --> Plat
    AdminPanel --> Age
    AdminPanel --> Modes
    AdminPanel --> Media
```

---

## 7. System Limitations

1. **No Visitor Accounts:** Likes and favorites are tied to an anonymous browser/guest session. Clearing browser storage/cookies or switching devices without a session transfer mechanism will result in a new empty favorites list.
2. **No E-Commerce or User-Generated Content:** The platform is a catalog and CMS only; visitors cannot purchase games, submit reviews, or upload media.
3. **Unresolved Technical & Policy Decisions:** Specific limits (e.g., max upload sizes, session expiration durations, game title/description translation strategy) are documented as open decisions in [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md) and must be finalized prior to implementation.
