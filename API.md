# REST API Documentation — GameRack

All state-changing endpoints (`POST`, `PUT`, `PATCH`, `DELETE`) require a valid `X-CSRF-Token` header matching the session/CSRF cookie (except `POST /api/admin/login`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, and `POST /api/store-requests` which use rate limiting). See [openapi.yml](file:///home/amir/github-projects/PhonePro/openapi.yml) for full schemas.

---

## 1. Public & Storefront Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check (verifies PostgreSQL & Redis connectivity) |
| `POST` | `/api/store-requests` | Submit a new gaming center onboarding request from `/` (rate-limited) |
| `GET` | `/api/stores/{store}/info` | Public store metadata + plan-filtered `customization` (returns `403`/`503` if inactive or subscription expired) |
| `GET` | `/api/stores/{store}/games` | Filter, search, sort, and paginate games enabled by `{store}` (reflects store `has_ps4`/`has_ps5`) |
| `GET` | `/api/stores/{store}/games/{slug}` | Published game detail + store PS4/PS5 availability + media + related games |
| `POST` | `/api/stores/{store}/games/{id}/like` | Add game to visitor's store-scoped install list (CSRF + rate-limited) |
| `DELETE` | `/api/stores/{store}/games/{id}/like` | Remove game from visitor's store-scoped install list |
| `GET` | `/api/stores/{store}/favorites` | List visitor's selected published/available games for `{store}` |

---

## 2. Authentication & Password Recovery

| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/admin/login` | Public (Rate-limited) | Authenticate Platform Admin (`username`) or Store Owner (`email`) |
| `POST` | `/api/admin/logout` | Authenticated + CSRF | Invalidate current session |
| `GET` | `/api/admin/me` | Authenticated | Current user profile, role, `store_id`, and `csrf_token` |
| `POST` | `/api/admin/change-password` | Authenticated + CSRF | Change own password and invalidate other sessions |
| `POST` | `/api/auth/forgot-password` | Public (Rate-limited) | Send 6-digit HMAC-OTP to email (generic `200 OK` response) |
| `POST` | `/api/auth/reset-password` | Public (Rate-limited) | Verify email + 6-digit OTP (max 5 attempts) and reset password |

---

## 3. Store Owner Panel (`/api/store/*`)

> Requires `store_owner` role. `store_id` is **always** derived from the authenticated session.

| Method | Path | Expired Subscription | Description |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/store/dashboard` | Allowed (Read-Only) | Store info, remaining subscription days/hours, plan entitlements, game counts |
| `GET` | `/api/store/billing` | Allowed (Read-Only) | Store's `subscription_payments` and `subscription_history` |
| `GET` | `/api/store/games` | Allowed (Read-Only) | Master published games joined with store's `is_available`, `has_ps4`, `has_ps5` |
| `PUT` | `/api/store/games/{game_id}` | **Blocked (`403`)** | Toggle `is_available`, `has_ps4`, `has_ps5` (validated against master `game_platforms`) |
| `GET` | `/api/store/customization` | Allowed (Read-Only) | Current store customization + plan entitlements |
| `PUT` | `/api/store/customization` | **Blocked (`403`)** | Update theme colors, hero text, `section_config`, social links (plan-gated) |
| `POST` | `/api/store/customization/banner` | **Blocked (`403`)** | Upload custom hero banner (`allow_custom_banner` required) |
| `GET` | `/api/store/design-requests` | Allowed (Read-Only) | List this store's custom design requests |
| `POST` | `/api/store/design-requests` | **Blocked (`403`)** | Submit new custom design/section request (`allow_custom_design_request` required) |

---

## 4. Platform Admin Panel (`/api/admin/*`)

> Requires `super_admin` or `admin` (`store_id IS NULL`). `StoreOwner` receives `403 Forbidden`.

- **Master Games & Media:** `GET /api/admin/dashboard`, `POST /api/admin/games`, `GET /api/admin/games/{id}`, `PUT /api/admin/games/{id}`, `DELETE /api/admin/games/{id}` (`Super Admin` only), `POST /api/admin/games/{id}/status`, `POST /api/admin/games/{id}/featured`, `POST /api/admin/games/{id}/media`, `PATCH /api/admin/games/{id}/media/reorder`, `DELETE /api/admin/media/{id}`.
- **Taxonomies:** `GET/POST/PUT /api/admin/categories`, `/api/admin/age-ratings`, `/api/admin/game-modes`, `/api/admin/platforms` (`Super Admin` only), `GET/POST /api/admin/companies`.
- **Storefront Companies:** `GET /api/stores/{store}/companies` (active studios with available game counts), `GET /api/stores/{store}/companies/{slug}` (studio metadata + available store games), and `company` CSV filter on `GET /api/stores/{store}/games`.
- **Stores, Billing & Plans:** `GET/POST /api/admin/stores`, `POST /api/admin/stores/{id}/renew` (requires `idempotency_key`), `PATCH /api/admin/stores/{id}/status`, `GET /api/admin/stores/{id}/billing`, `GET/POST/PUT /api/admin/plans` (`Super Admin`).
- **Requests & Audit:** `GET/PATCH /api/admin/store-requests`, `GET/PATCH /api/admin/design-requests`, `GET/POST/PUT /api/admin/admins` (`Super Admin`), `GET /api/admin/activity` (`Super Admin`), `GET/PUT /api/admin/settings`.
