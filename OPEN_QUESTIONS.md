# Open Questions & Decision Log

This document clearly separates **Confirmed Requirements**, **Preferred (Not Finalized) Decisions**, and **Unresolved Decisions** that require stakeholder input before implementation.

---

## 1. Confirmed Requirements (Baseline)

The following requirements and constraints are confirmed:

### 1.1 Functional & Product Requirements
- **Two Main Sections:** Public Website (no login required) and Admin Panel (username + password).
- **Public Capabilities:** Browse, search, filter, view game details, view image galleries, watch videos, like/unlike games, and view Favorites via anonymous guest sessions.
- **Game Attributes:** Title, Slug, Description, PS4 Cover Image, PS5 Cover Image, Platforms (PS4, PS5, or both), Multiple Categories, Age Rating, Multiple Game Modes, Image Gallery, Video Gallery, Release Date, Publication Status, Featured Status.
- **Cover Rule:** At least one cover image (PS4 or PS5) must exist per game.
- **Categories:** Persian name, English name, Persian description, English description, Slug, Image, Active status, Display order; multiple categories per game.
- **Media:** Multiple images and multiple videos per game; videos support both direct file uploads and external video URLs.
- **Configurable Taxonomies:** Age ratings (initial: PEGI 3, 7, 12, 16, 18) and Game modes (initial: Single Player, Multiplayer, Co-op, Online Co-op, Local Co-op, Split Screen, Online Multiplayer, Local Multiplayer) managed by admins.
- **Admin System:** Multiple admins with username/password authentication and initial roles `Super Admin` and `Admin`.
- **Languages:** Persian (RTL) and English (LTR), with bilingual categories and an architecture extensible to future languages.

### 1.2 Confirmed Infrastructure & Security Constraints
- **Primary Infrastructure Goal:** Minimize RAM usage, CPU usage, disk usage, number of running services, deployment/maintenance complexity, and unnecessary dependencies.
- **HTTPS Mandatory:** Public deployment MUST use HTTPS because the system uses admin authentication and secure session cookies.
- **Externalized Media:** Images and videos MUST be stored outside SQLite; the database stores metadata and file references only.

---

## 2. Preferred Decisions (Not Finalized)

The following architectural and product choices are **currently preferred** and represent the leading direction, pending final confirmation and evaluation:

### 2.1 Preferred Technology Stack
| Layer | Preferred Option | Status |
| :--- | :--- | :--- |
| **Architecture** | Single integrated monolithic Rust application (frontend + backend in one service) | Preferred |
| **Language & Runtime** | Rust + Tokio async runtime | Preferred |
| **Web Framework & Server** | Axum with built-in Rust HTTP server (Nginx not planned initially) | Preferred |
| **Rendering Strategy** | Server-Side Rendering (SSR) using Askama templates; HTML + CSS + minimal vanilla JS only where needed (likes, galleries, menus, small async ops); no heavy SPA | Preferred |
| **Search & Filtering** | URL query parameters processed server-side with indexed SQL queries | Preferred |
| **Database** | SQLite as primary source of truth (evaluate WAL mode, limited connections, short write transactions) | Preferred |
| **Caching** | Bounded in-memory caching (with TTL and memory limits) for rarely changed taxonomies; Redis not planned initially | Preferred |
| **Media Storage** | Local filesystem storage, separate from the database | Preferred |

### 2.2 Recommended Product & Operational Defaults
| Topic | Recommendation | Rationale |
| :--- | :--- | :--- |
| **Game Deletion Permission** | Allow `Super Admin` to permanently delete games; restrict `Admin` to unpublishing (`Draft`), or require confirmation. | Reduces accidental permanent data loss. |
| **Admin Activity / Audit Log** | Record key admin actions (create, edit, publish, delete, role changes) visible to `Super Admin`. | Essential for multi-admin accountability. |
| **Website Settings Access** | Restrict Website Settings to `Super Admin` only. | Protects global site configuration. |
| **Image Formats & Size Limit** | Allow `JPEG`, `PNG`, `WebP` (max `5–10 MB` per image); reject `SVG` uploads. | Balances quality, performance, and XSS safety. |
| **Video Upload Formats & Limit** | Allow `MP4` / `WebM` (max `100–250 MB` per video). | Broad browser compatibility and controlled storage cost. |
| **Missing Translation Fallback** | Fall back to English (or default site language) when an optional translation is missing. | Prevents blank UI labels. |
| **Catalog Pagination & Sorting** | Paginate catalog (e.g., 12–24 games/page) with sort by Release Date, Title, Featured, or Most Liked. | Keeps page loads fast as catalog grows. |

---

## 3. Unresolved Decisions (Require Stakeholder Input)

### 3.1 Unresolved Technical Decisions
| ID | Topic | Question / Evaluation Needed | Options / Considerations |
| :--- | :--- | :--- | :--- |
| `OQ-TECH-001` | **SQLite Access Library** | **`SQLx` vs `rusqlite`** — Which database access library should be used? | Evaluate async integration with Axum/Tokio, compile-time query checking, migration ergonomics, and connection/write-lock handling. |
| `OQ-TECH-002` | **HTTPS Termination** | **`Caddy` vs Direct HTTPS** — How should TLS/HTTPS be served in production? | Option A: Direct HTTPS inside the Rust application.<br>Option B: Caddy as a lightweight reverse proxy with automatic HTTPS certificate management. |
| `OQ-TECH-003` | **Server Sizing** | What are the **minimum target server RAM and CPU** specifications? | Needed to size SQLite connection limits, in-memory cache bounds, and concurrent upload limits. |
| `OQ-TECH-004` | **Hosting Environment** | What is the **exact deployment and hosting environment**? | e.g., bare-metal Linux VPS, systemd service, container, local server, OS distribution, and backup target. |
| `OQ-MEDIA-004` | **Media Scalability** | Will **local filesystem storage** remain sufficient as media volume (especially uploaded videos) grows? | Confirm expected media growth and whether a future migration trigger to object storage (e.g., S3-compatible) is needed. |

### 3.2 Unresolved Product & Policy Decisions
| ID | Category | Question | Options / Considerations |
| :--- | :--- | :--- | :--- |
| `OQ-LANG-001` | **Localization** | Should **Game Title** and **Game Description** be localized (separate Persian and English fields), or single-language? | A) Single title/description per game.<br>B) Bilingual title and description (`fa` and `en`). |
| `OQ-LANG-002` | **Localization** | What should the **default public language** be on first visit? | A) Persian (`fa`)<br>B) English (`en`)<br>C) Browser `Accept-Language` detection with fallback. |
| `OQ-LANG-003` | **URL Routing** | How should language be represented in URLs? | A) Path prefix (`/fa/games/...`, `/en/games/...`) — best for SEO.<br>B) Cookie/session preference only (same URL). |
| `OQ-GAME-001` | **Game Rules** | Should `BR-001` (at least one cover image) be enforced on **Save (even Draft)** or only on **Publish**? | Enforcing on Publish allows saving incomplete drafts; enforcing on Save ensures every record always has a cover. |
| `OQ-GAME-002` | **Game Rules** | If a game supports both PS4 and PS5, must **both** cover images be provided, or is one sufficient? | Currently confirmed: "At least one cover image (PS4 or PS5) must exist." Clarify if platform-specific covers are strictly required when both platforms are selected. |
| `OQ-PLAT-001` | **Platforms** | Are platforms strictly `PS4` and `PS5`, or should admins be able to add more platforms (e.g., `PS3`, `PSVR2`)? | Determines whether Platform creation is open in Admin Panel or seeded/locked. |
| `OQ-MEDIA-001` | **Media** | Which external video providers/URLs should be supported and embedded? | A) Specific allowlist (e.g., YouTube, Aparat, Vimeo) with embedded players.<br>B) Any valid HTTPS direct video/link. |
| `OQ-MEDIA-002` | **Media** | What are the exact maximum file sizes for uploaded images and videos? | Need concrete limits (e.g., 5 MB vs 10 MB for images; 100 MB vs 250 MB for videos). |
| `OQ-MEDIA-003` | **Media** | Is a **Category Image** mandatory or optional when creating a category? | Clarify validation rule. |
| `OQ-SESS-001` | **Guest Session** | How long should an anonymous guest session (and its likes) persist? | e.g., 30 days, 90 days, 1 year, or sliding expiration on visit. |
| `OQ-SESS-002` | **Public UI** | Should the public website display the **total like count** on each game, or only the visitor's own like/favorite toggle? | Showing aggregate counts may affect caching and abuse considerations. |
| `OQ-ADM-001` | **Admin Panel** | Can `Admin` role permanently delete games/categories, or only `Super Admin`? | See Permissions Matrix in [ADMIN_PANEL_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/ADMIN_PANEL_SPECIFICATION.md). |
| `OQ-ADM-002` | **Admin Panel** | Which specific **Website Settings** must be editable in the Admin Panel? | e.g., site title, logo, default language, featured count limit, social links, SEO metadata. |
| `OQ-ADM-003` | **Admin Panel** | Is an **Admin Activity / Audit Log** required in v1? | Recommended for multi-admin environments; confirm if in-scope for initial release. |
