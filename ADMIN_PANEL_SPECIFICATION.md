# Admin Panel Specification

## 1. Overview

The **Admin Panel** is the authenticated Content Management System (CMS) used by authorized administrators to manage the PlayStation Game Catalog, taxonomies, media assets, administrator accounts, and site-wide settings.

> **Preferred Architecture Note (Not Finalized):** Consistent with the resource-efficiency goal, the Admin Panel is intended to be served from the same monolithic Rust application using Server-Side Rendering (Askama HTML templates) with minimal vanilla JavaScript for targeted interactions (e.g., gallery reordering, confirmation prompts, and small async actions), avoiding a separate heavy SPA frontend.

---

## 2. Admin Authentication & Multiple Administrators

| ID | Requirement |
| :--- | :--- |
| `FR-ADM-AUTH-001` | Administrators MUST authenticate using a **username** and **password**. |
| `FR-ADM-AUTH-002` | Public self-registration for administrators MUST NOT exist; new administrator accounts can only be created by an authorized `Super Admin`. |
| `FR-ADM-AUTH-003` | The system MUST support multiple concurrent administrator accounts. |
| `FR-ADM-AUTH-004` | Authenticated administrators MUST be able to log out, invalidating their active session. |
| `FR-ADM-AUTH-005` | Deactivated administrator accounts MUST be immediately blocked from logging in and have any active sessions invalidated. |

---

## 3. Admin Roles & Permissions Matrix

The system defines two initial roles: **`Super Admin`** and **`Admin`**.

### 3.1 Role Definitions

- **`Super Admin`**: Full system authority, including all catalog/CMS operations, website settings, administrator account management, and role assignments.
- **`Admin`**: Day-to-day content manager with full permissions over games, categories, platforms, age ratings, game modes, and media, but **restricted** from managing administrator accounts/roles and sensitive system-level settings.

### 3.2 Permissions Matrix

| Module / Action | Super Admin | Admin | Notes |
| :--- | :---: | :---: | :--- |
| **Dashboard**: View metrics & overview | Yes | Yes | |
| **Games**: View, Create, Edit, Publish/Unpublish, Feature | Yes | Yes | |
| **Games**: Delete | Yes | **[Open Question]** | Confirm whether `Admin` can permanently delete games or only `Super Admin` (see [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)). |
| **Categories**: View, Create, Edit, Reorder, Activate/Deactivate | Yes | Yes | |
| **Platforms**: View, Create, Edit, Activate/Deactivate | Yes | Yes | |
| **Age Ratings**: View, Create, Edit, Activate/Deactivate | Yes | Yes | |
| **Game Modes**: View, Create, Edit, Activate/Deactivate | Yes | Yes | |
| **Media**: Upload images/videos, add external URLs, reorder, delete | Yes | Yes | |
| **Website Settings**: View & Modify | Yes | No *(Recommended)* | Recommended `Super Admin` only. |
| **Administrators**: View list, Create, Edit, Change Role, Deactivate/Delete | Yes | No | Strictly `Super Admin` only. |
| **Own Profile**: Change own password | Yes | Yes | |
| **Activity / Audit Logs**: View | Yes | No *(Recommended)* | Recommended `Super Admin` only. |

---

## 4. Dashboard

The Dashboard serves as the landing page after admin login.

- **Confirmed Purpose:** Provide quick navigation to core CMS modules and an at-a-glance status of the catalog.
- **[Recommendation] Dashboard Widgets:**
  - Total Games count (broken down by `Published` vs `Draft` and `Featured`).
  - Total Active Categories.
  - Total Guest Likes / Top Liked Games.
  - Quick-action buttons (e.g., "Add New Game", "Manage Categories").
  - Recent catalog updates (requires Activity/Audit Log).

---

## 5. Game Management

Administrators MUST be able to:
1. **List & Search Games:** View a paginated table of all games (including `Draft` and `Published`), filter by publication status, platform, category, featured status, and search by title/slug.
2. **Create & Edit Games:** Manage all game fields (`Title`, `Slug`, `Description`, `PS4 Cover Image`, `PS5 Cover Image`, `Platforms`, `Categories`, `Age Rating`, `Game Modes`, `Release Date`, `Publication Status`, `Featured Status`).
3. **Enforce Cover & Platform Rules:**
   - At least one platform (`PS4` or `PS5`) MUST be selected.
   - At least one cover image (`PS4 Cover` or `PS5 Cover`) MUST be present (`BR-001`).
4. **Manage Galleries:** Upload/attach multiple gallery images and multiple gallery videos (uploaded files or external URLs) and define their display order.
5. **Quick Toggles:** Toggle `Featured` status and `Publication Status` (`Draft` <-> `Published`), subject to `BR-003` validation.

---

## 6. Category Management

Administrators MUST be able to:
1. **List Categories:** View all categories (active and inactive) sorted by `Display Order`.
2. **Create & Edit Categories:** Manage `Persian Name`, `English Name`, `Persian Description`, `English Description`, `Slug`, `Image`, `Active Status`, and `Display Order`.
3. **Activate / Deactivate:** Toggle `Active Status` without deleting historical game associations (`BR-007`).
4. **Reorder:** Adjust `Display Order` to control how categories appear on the public website.

---

## 7. Platform Management

Administrators MUST be able to:
1. View configured platforms (initially `PS4` and `PS5`).
2. Edit platform metadata (e.g., display name, slug/code, active status, display order).
3. **[Open Question]** Whether administrators can add new platforms beyond PS4/PS5 (e.g., PS3, PS Vita, PSVR2) or if platforms are strictly limited to PS4 and PS5.

---

## 8. Age Rating Management

Administrators MUST be able to:
1. View all configured age ratings (seeded with `PEGI 3`, `PEGI 7`, `PEGI 12`, `PEGI 16`, `PEGI 18`).
2. Create new age ratings and edit existing ones (code/label, description, icon/badge if applicable, display order, active status).
3. Deactivate or delete unused age ratings. Deleting an age rating currently assigned to one or more games MUST be prevented (or require reassignment first).

---

## 9. Game Mode Management

Administrators MUST be able to:
1. View all configured game modes (seeded with `Single Player`, `Multiplayer`, `Co-op`, `Online Co-op`, `Local Co-op`, `Split Screen`, `Online Multiplayer`, `Local Multiplayer`).
2. Create, edit (including Persian and English labels), reorder, and activate/deactivate game modes.
3. Prevent hard deletion if referenced by existing games (prefer deactivation).

---

## 10. Media Management

Within the Admin Panel (both inline inside Game/Category forms and/or via a dedicated Media Library view):
- Upload cover images, category images, and gallery images.
- Upload video files directly.
- Add external video URLs.
- Reorder gallery items and remove media items.
- Full requirements are defined in [MEDIA_MANAGEMENT_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/MEDIA_MANAGEMENT_SPECIFICATION.md).

---

## 11. Website Settings

`Super Admin` users should be able to configure global website settings from the Admin Panel.

**[Recommendation] Initial Settings Scope:**
- Site Title / Name (Persian & English).
- Default Public Language (`fa` or `en`).
- Catalog pagination size (games per page).
- Maximum number of Featured games displayed on the homepage.
- Maintenance mode toggle (optional).

*(Finalized list of settings is tracked in [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md).)*

---

## 12. Admin Activity and Management

### 12.1 Administrator Account Management (`Super Admin` Only)
- View list of all administrators (username, role, active status, creation date, last login).
- Create new administrator (`username`, `password`, `role`).
- Update role (`Super Admin` <-> `Admin`) or active status (`Active` <-> `Inactive`).
- Reset another administrator's password.
- Safeguard (`BR-008`): Cannot delete or demote the last remaining active `Super Admin`.

### 12.2 Admin Activity / Audit Trail
- **[Recommendation]** The system should record an immutable audit log of key administrative actions (actor admin ID, action type, target entity type/ID, timestamp, and summary) for accountability and troubleshooting.
