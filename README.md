# PlayStation Game Catalog & CMS — Project Documentation

## 1. Project Overview

The **PlayStation Game Catalog & CMS** is a bilingual (Persian and English) web platform designed to showcase PlayStation games (PS4 and PS5) to public visitors while providing a dedicated Content Management System (CMS) for administrators to manage catalog entries, taxonomies, media assets, and site configuration.

Public visitors can browse, search, filter, and inspect detailed game pages—including image galleries, uploaded or externally linked videos, age ratings, supported platforms, and game modes—and bookmark their favorite titles via anonymous guest sessions without creating an account. Administrators authenticate with a username and password to manage all catalog content and system settings under a role-based access control model.

---

## 2. Project Purpose

The primary goals of the system are:

1. **Public Discovery:** Provide an intuitive, fast, and responsive catalog where visitors can discover PlayStation 4 and PlayStation 5 games, explore rich media, and curate a personal favorites list without registration friction.
2. **Structured Content Management:** Empower multiple administrators with distinct permission levels (`Super Admin` and `Admin`) to create, edit, organize, and publish game entries, categories, platforms, age ratings, game modes, and media assets.
3. **Bilingual Accessibility:** Support both **Persian (`fa`, RTL)** and **English (`en`, LTR)** out of the box, with an extensible architecture that accommodates additional languages in the future.

---

## 3. Main System Components

```mermaid
flowchart TB
    Visitor["Public Visitor (No Account)"] --> PublicWeb["Public Website (RTL / LTR)"]
    Admin["Administrator (Super Admin / Admin)"] --> AdminPanel["Admin Panel (CMS)"]

    PublicWeb --> Catalog["Game Catalog & Search/Filter"]
    PublicWeb --> MediaViewer["Image & Video Galleries"]
    PublicWeb --> GuestLikes["Anonymous Guest Session & Likes/Favorites"]

    AdminPanel --> GameMgmt["Game Management"]
    AdminPanel --> TaxonomyMgmt["Categories, Platforms, Age Ratings, Game Modes"]
    AdminPanel --> MediaMgmt["Media Management (Uploads & External URLs)"]
    AdminPanel --> AdminMgmt["Admin & Role Management"]
    AdminPanel --> SettingsMgmt["Website Settings"]

    Catalog --> CoreData["Conceptual Data & Storage Layer"]
    GuestLikes --> CoreData
    GameMgmt --> CoreData
    TaxonomyMgmt --> CoreData
    MediaMgmt --> CoreData
    AdminMgmt --> CoreData
    SettingsMgmt --> CoreData
```

| Component | Description | Primary Users |
| :--- | :--- | :--- |
| **Public Website** | Customer-facing catalog supporting browsing, searching, filtering, game detail views, image/video galleries, and anonymous like/favorite management. | Public Visitors |
| **Admin Panel (CMS)** | Authenticated back-office interface for managing games, categories, platforms, age ratings, game modes, media assets, website settings, and administrator accounts. | Super Admins, Admins |
| **Guest Session & Engagement** | Anonymous session mechanism that associates likes and favorites with a visitor without requiring registration or login. | Public Visitors |
| **Media Management** | Subsystem handling cover images (PS4/PS5), category images, gallery images, direct video uploads, and external video links. | Administrators |
| **Multilingual Layer** | Localization framework supporting Persian (RTL) and English (LTR), bilingual category/mode metadata, and future language expansion. | Visitors & Administrators |

---

## 4. Project Scope

### 4.1 In Scope (Documentation & Confirmed Requirements)

- Public game catalog with browsing, keyword search, and multi-criteria filtering.
- Game detail pages displaying cover art (PS4 and/or PS5), descriptions, metadata, image galleries, and video galleries.
- Anonymous guest sessions for liking/unliking games and viewing a personal favorites list.
- Role-based Admin Panel (`Super Admin` and `Admin`) authenticated via username and password.
- Full CRUD and lifecycle management for Games, Categories, Platforms, Age Ratings, and Game Modes.
- Dual video support: direct video file uploads and external video URLs.
- Persian (RTL) and English (LTR) support, with extensibility for future languages.

### 4.2 Out of Scope (Current Phase)

- Application source code, UI components, database schemas, scripts, or infrastructure configuration.
- Visitor registration, login, user profiles, comments, or reviews.
- E-commerce, pricing, shopping carts, or payment processing.
- Finalized hosting/deployment environment and unresolved technical choices (captured in [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)).

---

## 5. Infrastructure Goal & Preferred Architecture Direction

> **Status:** The infrastructure constraint below is **confirmed**. The technology stack listed is **currently preferred** and **not yet finalized**; see [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md) for open evaluations.

### 5.1 Primary Infrastructure Goal
Every architectural decision must prioritize **minimizing hardware resource consumption and operational simplicity**:
- Minimize RAM, CPU, and disk usage.
- Minimize the number of running services and avoid unnecessary dependencies.
- Minimize deployment and maintenance complexity.

### 5.2 Preferred Technology Stack (Pending Finalization)
- **Architecture:** Single integrated monolithic Rust application (frontend + backend in one service).
- **Backend & Rendering:** Rust, Axum, Tokio, Server-Side Rendering (SSR) with Askama templates.
- **Frontend:** Server-generated HTML, CSS, and minimal vanilla JavaScript (no heavy SPA framework).
- **Database & Cache:** SQLite (`SQLx` vs `rusqlite` under evaluation) with bounded in-memory caching (TTL + memory limits); Redis is not planned initially.
- **Media Storage:** Local filesystem, separate from SQLite.
- **Web Server & HTTPS:** Built-in Rust HTTP server; Nginx is not planned initially. Caddy (reverse proxy with automatic HTTPS) vs direct HTTPS in Rust is under evaluation.

---

## 6. Documentation Index

| Document | Purpose | Link |
| :--- | :--- | :--- |
| **README** | Project overview, purpose, main components, scope, and documentation index. | [README.md](file:///home/amir/github-projects/PhonePro/README.md) |
| **Project Specification** | Complete functional and non-functional requirements, business rules, validations, and system limitations. | [PROJECT_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/PROJECT_SPECIFICATION.md) |
| **User Flows** | Step-by-step journeys for public visitors and administrators across all 21 core workflows. | [USER_FLOWS.md](file:///home/amir/github-projects/PhonePro/USER_FLOWS.md) |
| **Admin Panel Specification** | Detailed requirements for authentication, roles, permissions, dashboard, and all CMS management modules. | [ADMIN_PANEL_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/ADMIN_PANEL_SPECIFICATION.md) |
| **Data Model Specification** | Conceptual entities, attributes, relationships, cardinalities, and data constraints. | [DATA_MODEL_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/DATA_MODEL_SPECIFICATION.md) |
| **Media Management Specification** | Image/video upload rules, external video URLs, thumbnails, metadata, ordering, validation, and storage concepts. | [MEDIA_MANAGEMENT_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/MEDIA_MANAGEMENT_SPECIFICATION.md) |
| **Multilingual Specification** | Persian/English support, RTL/LTR behavior, translation management, fallbacks, and future language expansion. | [MULTILINGUAL_SPECIFICATION.md](file:///home/amir/github-projects/PhonePro/MULTILINGUAL_SPECIFICATION.md) |
| **Security Requirements** | Guest session security, admin authentication, RBAC, upload security, rate limiting, validation, and privacy. | [SECURITY_REQUIREMENTS.md](file:///home/amir/github-projects/PhonePro/SECURITY_REQUIREMENTS.md) |
| **Open Questions** | Clear separation of confirmed requirements, recommended options, and unresolved decisions requiring stakeholder input. | [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md) |
