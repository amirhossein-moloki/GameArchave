# Multilingual Specification

## 1. Overview

The PlayStation Game Catalog & CMS MUST support **Persian (`fa`)** and **English (`en`)** and be designed so additional languages can be added in the future without structural rewrites (`FR-LANG-001`–`FR-LANG-004`).

---

## 2. Supported Languages & Directionality

| Language | ISO Code | Script Direction | Status |
| :--- | :---: | :---: | :--- |
| **Persian (Farsi)** | `fa` | `RTL` (Right-to-Left) | Mandatory (Initial) |
| **English** | `en` | `LTR` (Left-to-Right) | Mandatory (Initial) |
| **Future Languages** | e.g., `ar`, `fr`, `de` | Configurable (`rtl` / `ltr`) | Supported by architecture |

---

## 3. RTL and LTR Behavior

| ID | Requirement |
| :--- | :--- |
| `FR-LANG-RTL-001` | Switching to Persian (`fa`) MUST set document direction to `rtl` (`dir="rtl"`, `lang="fa"`). |
| `FR-LANG-RTL-002` | Switching to English (`en`) MUST set document direction to `ltr` (`dir="ltr"`, `lang="en"`). |
| `FR-LANG-RTL-003` | Layout mirroring MUST apply to navigation bars, sidebars, filter panels, cards, breadcrumbs, modals, and form labels. |
| `FR-LANG-RTL-004` | Directional icons (e.g., next/previous arrows in galleries, pagination chevrons) MUST mirror appropriately between RTL and LTR. |
| `FR-LANG-RTL-005` | Media players, video controls, slugs, URLs, and numeric codes (e.g., `PEGI 18`, `PS4`, `PS5`) MUST remain readable and properly aligned in mixed-direction (BiDi) contexts. |
| `FR-LANG-RTL-006` | Typography MUST use appropriate Persian-capable fonts in RTL mode and Latin fonts in LTR mode. |
| `FR-LANG-RTL-007` | *(Preferred SSR Alignment)* Server-side templates (e.g., Askama) SHOULD render the `dir` (`rtl`/`ltr`), `lang` attribute, and localized strings directly on the server per request. |

---

## 4. Translatable Content Scope

### 4.1 Confirmed Mandatory Translations
1. **Public & Admin UI Chrome:** Navigation, buttons, labels, filter headings, validation messages, empty states, and error messages MUST be localized in both Persian and English.
2. **Categories:** Every category MUST support:
   - Persian Name (`name_fa`)
   - English Name (`name_en`)
   - Persian Description (`description_fa`)
   - English Description (`description_en`)
3. **Game Modes:** Game mode labels (e.g., `Single Player`, `Co-op`) MUST support localized display names in Persian and English.

### 4.2 Unconfirmed Translation Scope (Open Question)
- **Game Title & Description:** It is currently unconfirmed whether each `Game` has a single title/description or separate Persian and English titles/descriptions (see `OQ-LANG-001` in [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)).

---

## 5. Translation Management

- **Static UI Strings:** Managed via structured locale resource files keyed by language code (`fa`, `en`, ...).
- **Dynamic CMS Content (Categories, Game Modes, etc.):** Managed directly inside the Admin Panel forms, presenting clearly labeled inputs/tabs for each active language (e.g., "Persian (FA)" and "English (EN)").

---

## 6. Missing Translation Behavior

| Scenario | Behavior |
| :--- | :--- |
| **Mandatory Fields (e.g., Category Name)** | Validation MUST require both `fa` and `en` names before saving/activating. |
| **Optional Fields or Future Languages** | **[Recommendation]** If a translation for the active language is missing, the system should fall back to the configured default language (or English) rather than displaying blank text or crashing. |
| **UI String Missing** | Fall back to the default locale key value; never expose raw internal key identifiers if avoidable in production. |

---

## 7. Future Language Expansion

To satisfy `FR-LANG-004`:
1. **No Hardcoded Bilingual Columns in Extensible Design:** Dynamic translatable entities (`Category`, `GameMode`, etc.) SHOULD use a normalized translation structure keyed by `language_code` rather than fixed `_fa` / `_en` columns that require schema migrations for a third language.
2. **Language Registry:** Active languages, display names, and `rtl`/`ltr` direction flags SHOULD be driven by a central language configuration/table.
3. **Locale Routing:** **[Recommendation]** Use URL prefixing (e.g., `/fa/...`, `/en/...`) for SEO and shareable localized links (tracked in [OPEN_QUESTIONS.md](file:///home/amir/github-projects/PhonePro/OPEN_QUESTIONS.md)).
