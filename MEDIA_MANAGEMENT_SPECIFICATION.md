# Media Management Specification

## 1. Overview

This document defines the functional, validation, storage, and permission requirements for all visual and video media in the PlayStation Game Catalog & CMS, covering:
- Game cover images (`PS4 Cover`, `PS5 Cover`)
- Category images
- Game image galleries
- Game video galleries (direct uploads and external video URLs)

---

## 2. Media Categories & Usage

| Media Role | Parent Entity | Source Allowed | Cardinality |
| :--- | :--- | :--- | :--- |
| **PS4 Cover Image** | `Game` | Uploaded File | 0 or 1 per game (at least one of PS4/PS5 cover required) |
| **PS5 Cover Image** | `Game` | Uploaded File | 0 or 1 per game (at least one of PS4/PS5 cover required) |
| **Category Image** | `Category` | Uploaded File | 0 or 1 per category |
| **Gallery Image** | `Game` | Uploaded File | 0 to N per game, ordered |
| **Gallery Video** | `Game` | Uploaded File **OR** External URL | 0 to N per game, ordered |

---

## 3. Image Uploads

| ID | Requirement |
| :--- | :--- |
| `FR-MEDIA-IMG-001` | Administrators MUST be able to upload image files for PS4 covers, PS5 covers, category images, and game gallery images. |
| `FR-MEDIA-IMG-002` | Gallery images MUST support multi-file selection or sequential uploads to attach multiple images to a single game. |
| `FR-MEDIA-IMG-003` | Replacing a cover image or category image MUST update the reference and schedule/perform cleanup of the replaced unused file (if not referenced elsewhere). |
| `FR-MEDIA-IMG-004` | **[Recommendation]** Accepted image formats should include `JPEG`, `PNG`, and `WebP` (excluding `SVG` for untrusted/CMS uploads unless strictly sanitized, to prevent stored XSS). |

---

## 4. Video Management (Dual Source)

Each game's video gallery MUST support two distinct source types:

### 4.1 Direct Video File Uploads
| ID | Requirement |
| :--- | :--- |
| `FR-MEDIA-VID-001` | Administrators MUST be able to upload video files directly to a game's video gallery (`source_type = UPLOADED_FILE`). |
| `FR-MEDIA-VID-002` | Uploaded videos MUST be playable directly on the public Game Detail page using standard web video playback. |
| `FR-MEDIA-VID-003` | **[Recommendation]** Accepted video formats should include `MP4` (H.264/AAC) and `WebM` for broad browser compatibility. |

### 4.2 External Video Links
| ID | Requirement |
| :--- | :--- |
| `FR-MEDIA-VID-004` | Administrators MUST be able to add external video URLs to a game's video gallery (`source_type = EXTERNAL_URL`). |
| `FR-MEDIA-VID-005` | External URLs MUST be validated as well-formed `http://` or `https://` URLs; dangerous URI schemes (`javascript:`, `data:`, `vbscript:`) MUST be rejected. |
| `FR-MEDIA-VID-006` | **[Open Question]** Whether external video URLs are restricted to specific embeddable providers (e.g., YouTube, Aparat, Vimeo) or allow any valid HTTPS video/embed link (see [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)). |

---

## 5. Thumbnails & Media Metadata

### 5.1 Thumbnails
- **Images:** **[Recommendation]** The system should generate or serve appropriately sized thumbnails for catalog cards and gallery grids to optimize page load performance.
- **Videos:**
  - Administrators SHOULD be able to upload a custom thumbnail image for any video item (uploaded or external).
  - **[Recommendation]** If no custom thumbnail is provided for an external video from a supported provider (e.g., YouTube), the system may fetch/derive the provider's thumbnail or display a default video placeholder.

### 5.2 Media Metadata
Each `MediaItem` supports:
- `media_type` (`IMAGE` or `VIDEO`)
- `source_type` (`UPLOADED_FILE` or `EXTERNAL_URL`)
- `title` (optional caption/title)
- `alt_text` (optional accessibility text for images)
- `display_order` (integer controlling sequence)
- `mime_type` and `file_size_bytes` (for uploaded files)

---

## 6. Gallery Behavior & Ordering

| ID | Requirement |
| :--- | :--- |
| `FR-MEDIA-GAL-001` | Image galleries and video galleries MUST preserve the `display_order` configured by administrators. |
| `FR-MEDIA-GAL-002` | Administrators MUST be able to reorder items within a game's image gallery and video gallery independently. |
| `FR-MEDIA-GAL-003` | On the public Game Detail page, cover images (PS4/PS5) are displayed in the game header/summary, while gallery images and gallery videos appear in their respective gallery sections. |
| `FR-MEDIA-GAL-004` | If a game has no gallery images or no videos, the corresponding empty gallery section SHOULD be gracefully hidden on the public website. |

---

## 7. File Validation Rules

| Validation Check | Requirement |
| :--- | :--- |
| **Extension & MIME Check** | File extension and `Content-Type` MUST match an explicit allowlist. |
| **Magic-Byte / Signature Inspection** | Server MUST inspect file headers/magic bytes to verify actual file type (preventing renamed executables). |
| **File Size Limit** | Uploads exceeding configured maximum sizes MUST be rejected before full persistence. *(Recommended defaults: Images `<= 5–10 MB`, Videos `<= 100–250 MB`; exact limits in [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md).)* |
| **Filename Sanitization** | Original user-supplied filenames MUST NOT be used directly on disk; the server MUST generate safe, unique identifiers (e.g., UUIDs) for stored files. |

---

## 8. Storage Requirements

- **External to Database:** Images and videos MUST be stored outside SQLite (never as database BLOBs); the database stores only media metadata and file references.
- **Preferred Initial Storage (Not Finalized):** Local filesystem storage, separate from the database directory, is currently preferred to minimize services, latency, and operational complexity.
- **Storage Abstraction:** Media persistence SHOULD remain abstracted behind a storage interface so the system can migrate to object storage if media volume outgrows local disk (see `OQ-MEDIA-004` in [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)).
- **Public Delivery:** Published game/category media MUST be accessible via clean URLs for public visitors, while preventing directory listing or unauthorized writes.
- **Orphan Cleanup:** Deleting a media item, replacing a cover image, or deleting a game/category MUST remove or mark for cleanup the underlying stored file(s).
- **Backup Requirements:** Because media files live separately on the local filesystem alongside the SQLite database file, deployment procedures MUST include coordinated backups of both the SQLite database and the media directory.

---

## 9. Media Management Permissions

| Action | Public Visitor | Admin | Super Admin |
| :--- | :---: | :---: | :---: |
| View published game/category media | Yes | Yes | Yes |
| View draft game media | No | Yes | Yes |
| Upload images / videos | No | Yes | Yes |
| Add external video URLs | No | Yes | Yes |
| Reorder / edit metadata / delete media | No | Yes | Yes |
