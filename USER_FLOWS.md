# User Flows

This document defines all core user journeys for **Public Visitors** and **Administrators**.

---

## 1. Public Visitor Flows

### 1.1 Visitor Entering the Website
- **Actor:** Public Visitor
- **Preconditions:** None.
- **Trigger:** Visitor navigates to the website URL.
- **Main Flow:**
  1. System determines the active language (default language or stored preference/URL locale) and sets page direction (`RTL` for Persian, `LTR` for English).
  2. System checks for an existing anonymous guest session token; if absent or invalid, a new guest session is initialized (or deferred until first stateful action, per session policy).
  3. System loads featured published games, active categories, and the initial catalog view.
  4. Visitor sees the public homepage/catalog without any login prompt.
- **Postconditions:** Visitor is on the public website with an active language and ready to browse or interact.

### 1.2 Browsing Games
- **Actor:** Public Visitor
- **Preconditions:** At least one published game exists.
- **Main Flow:**
  1. Visitor navigates to the game catalog or selects a category.
  2. System retrieves only `Published` games matching the current view.
  3. System renders game cards showing title, primary/platform cover image(s), supported platforms (PS4/PS5), age rating, and like indicator.
  4. Visitor scrolls or navigates pages to view additional games.
- **Alternative Flow:** If no published games exist, system displays a localized empty-state message.

### 1.3 Searching and Filtering
- **Actor:** Public Visitor
- **Main Flow:**
  1. Visitor enters a keyword in the search bar and/or selects one or more filters: Platform (`PS4`, `PS5`), Category, Age Rating, Game Mode.
  2. *(Preferred SSR Behavior)* Filter selections and search terms are encoded as URL query parameters and processed server-side against indexed queries, returning server-rendered results.
  3. System queries `Published` games matching all selected criteria simultaneously.
  4. System updates the displayed game list and result count.
  5. Visitor can clear individual filters or reset all filters to return to the full catalog.
- **Alternative Flow:** If zero games match the search/filter combination, system displays a "No games found" state with an option to reset filters.

### 1.4 Opening Game Details
- **Actor:** Public Visitor
- **Preconditions:** Target game has `Publication Status = Published`.
- **Main Flow:**
  1. Visitor clicks a game card or navigates directly to `/games/<slug>` (or localized equivalent).
  2. System looks up the game by `slug` and verifies it is `Published`.
  3. System renders the Game Detail page: Title, Description, PS4/PS5 Cover Images, Platforms, Categories, Age Rating, Game Modes, Release Date, Image Gallery, Video Gallery, and Like/Unlike button.
- **Error Flow:** If the slug does not exist or the game is `Draft`/unpublished, system returns a 404 Not Found page.

### 1.5 Viewing Galleries (Images & Videos)
- **Actor:** Public Visitor
- **Preconditions:** Visitor is on a Game Detail page.
- **Main Flow (Image Gallery):**
  1. Visitor views the ordered image thumbnails in the game's image gallery.
  2. Visitor clicks an image to open an enlarged/lightbox view (enhanced with lightweight vanilla JavaScript).
  3. Visitor navigates next/previous across gallery images or closes the viewer.
- **Main Flow (Video Gallery):**
  1. Visitor views the ordered video items in the game's video gallery.
  2. Visitor selects a video item.
  3. If the video is an **uploaded file**, system plays it in an embedded HTML5 video player.
  4. If the video is an **external video link**, system renders the embedded player or opens/links safely according to the external provider policy.

### 1.6 Liking a Game

```mermaid
sequenceDiagram
    actor Visitor
    participant Web as Public Website
    participant Session as Guest Session Store
    participant Catalog as Game Catalog

    Visitor->>Web: Clicks "Like" on a published game
    Web->>Session: Check guest session token
    alt No valid session exists
        Session-->>Web: Create new anonymous guest session
    end
    Web->>Catalog: Record GameLike (session_id, game_id)
    Catalog-->>Web: Confirm like saved
    Web-->>Visitor: Update UI state to "Liked"
```

- **Actor:** Public Visitor
- **Preconditions:** Visitor is viewing a published game (on catalog card or detail page) not yet liked in their current session.
- **Main Flow:**
  1. Visitor clicks the "Like" button.
  2. System validates or creates the visitor's anonymous guest session.
  3. System creates a `GameLike` association between the guest session and the game (enforcing uniqueness so duplicate likes are not created).
  4. UI updates immediately to reflect the liked state.

### 1.7 Removing a Like
- **Actor:** Public Visitor
- **Preconditions:** Visitor has an active guest session that currently likes the target game.
- **Main Flow:**
  1. Visitor clicks the "Unlike" / active "Like" button on a game card, Game Detail page, or Favorites page.
  2. System removes the `GameLike` association for that `(guest_session, game)`.
  3. UI updates to show the unliked state (and removes the game from the Favorites list if currently viewing Favorites).

### 1.8 Viewing Favorites
- **Actor:** Public Visitor
- **Main Flow:**
  1. Visitor navigates to the Favorites page.
  2. System reads the visitor's anonymous guest session identifier.
  3. System fetches all `Published` games associated with that session's `GameLike` records.
  4. System displays the liked games, allowing the visitor to open details or remove likes.
- **Alternative Flow:** If no session exists or no games are liked, system displays an empty Favorites state with a link back to browse games.

---

## 2. Administrator Flows

### 2.1 Admin Login
- **Actor:** Administrator (`Super Admin` or `Admin`)
- **Main Flow:**
  1. Admin navigates to the Admin Panel login page.
  2. Admin enters `username` and `password`.
  3. System validates credentials against stored hashed passwords and checks that the admin account is active.
  4. On success, system creates an authenticated admin session and redirects to the Admin Dashboard.
- **Error Flow:** On invalid credentials or inactive account, system displays a generic authentication error (without revealing whether username or password was wrong) and applies rate-limiting/throttling rules.

### 2.2 Admin Logout
- **Actor:** Authenticated Administrator
- **Main Flow:**
  1. Admin clicks "Logout" in the Admin Panel.
  2. System invalidates/destroys the server-side admin session and clears the session cookie/token.
  3. System redirects to the Admin Login page.

### 2.3 Creating a Game
- **Actor:** Authenticated Administrator
- **Preconditions:** Admin is logged in; required taxonomies (Categories, Platforms, Age Ratings, Game Modes) exist.
- **Main Flow:**
  1. Admin opens "Games" -> "Create New Game".
  2. Admin enters Title, Slug (auto-generated or manual), Description, Release Date, Featured toggle, and Publication Status (`Draft` or `Published`).
  3. Admin selects Platforms (`PS4`, `PS5`, or both), Categories (one or more), Age Rating, and Game Modes (one or more).
  4. Admin uploads PS4 Cover Image and/or PS5 Cover Image (at least one cover image required).
  5. Optionally, admin adds Gallery Images and Gallery Videos (uploaded files or external URLs).
  6. Admin submits the form.
  7. System validates all fields (`VR-001`–`VR-007`, `BR-001`, `BR-003`) and saves the game.
- **Error Flow:** Validation failures highlight specific fields and prevent saving until corrected.

### 2.4 Editing a Game
- **Actor:** Authenticated Administrator
- **Main Flow:**
  1. Admin selects an existing game from the Games list.
  2. Admin modifies any metadata, cover images, taxonomy assignments, gallery items, or featured/publication status.
  3. System validates changes (ensuring slug uniqueness and at least one cover image remains).
  4. System persists updates and reflects changes immediately on the public website if `Published`.

### 2.5 Publishing a Game

```mermaid
stateDiagram-v2
    [*] --> Draft : Create Game (Draft)
    Draft --> Published : Publish (Passes BR-003 Validation)
    Published --> Draft : Unpublish
    Draft --> [*] : Delete
    Published --> [*] : Delete
```

- **Actor:** Authenticated Administrator
- **Preconditions:** Game exists in `Draft` status.
- **Main Flow:**
  1. Admin opens a `Draft` game (or uses a quick-publish action in the Games list).
  2. Admin changes `Publication Status` to `Published` and saves.
  3. System verifies publication gate (`BR-003`: valid title, unique slug, at least one platform, at least one cover image).
  4. Game becomes visible on the public website.
- **Error Flow:** If mandatory fields are missing, publication is blocked with clear validation messages.

### 2.6 Managing Categories
- **Actor:** Authenticated Administrator
- **Main Flow:**
  1. Admin navigates to "Categories".
  2. To **create/edit**: Admin provides Persian Name, English Name, Persian Description, English Description, Slug, Category Image, Display Order, and Active Status.
  3. To **reorder**: Admin updates `Display Order` values (or drags/drops) to control public display sequence.
  4. To **deactivate**: Admin toggles `Active Status` to inactive; category is hidden from public filters while preserving existing game links.

### 2.7 Managing Platforms
- **Actor:** Authenticated Administrator
- **Main Flow:**
  1. Admin navigates to "Platforms".
  2. Admin views configured platforms (`PS4`, `PS5`, etc.).
  3. Admin can edit platform display metadata, ordering, or active status (subject to system rules protecting core PS4/PS5 usage).

### 2.8 Managing Age Ratings
- **Actor:** Authenticated Administrator
- **Main Flow:**
  1. Admin navigates to "Age Ratings".
  2. Admin views existing ratings (e.g., `PEGI 3`, `PEGI 7`, `PEGI 12`, `PEGI 16`, `PEGI 18`).
  3. Admin creates a new rating, edits an existing rating's label/code/description, or deactivates/deletes an unused rating.
- **Error Flow:** Attempting to delete an age rating currently assigned to games is blocked (or requires reassignment/deactivation).

### 2.9 Managing Game Modes
- **Actor:** Authenticated Administrator
- **Main Flow:**
  1. Admin navigates to "Game Modes".
  2. Admin views existing modes (e.g., `Single Player`, `Multiplayer`, `Co-op`, `Online Co-op`, `Local Co-op`, `Split Screen`, `Online Multiplayer`, `Local Multiplayer`).
  3. Admin creates, edits (including localized names), reorders, or deactivates/deletes game modes.

### 2.10 Uploading Images
- **Actor:** Authenticated Administrator
- **Main Flow:**
  1. Within Game or Category management, admin selects an image upload control (PS4 Cover, PS5 Cover, Category Image, or Game Gallery Image).
  2. Admin selects one or more image files from their device.
  3. System validates file format, MIME type, content signature, and size limits.
  4. System stores the image, generates/links thumbnails if configured, and attaches the image to the entity with an assigned display order.
- **Error Flow:** Unsupported format or oversized file is rejected with a clear error message.

### 2.11 Uploading Video Files
- **Actor:** Authenticated Administrator
- **Main Flow:**
  1. Within a game's Video Gallery section, admin chooses "Upload Video File".
  2. Admin selects a video file and optionally provides a title/caption and thumbnail.
  3. System validates video format, MIME type, and file size limits.
  4. System stores the video file and adds it to the game's ordered video gallery with `source_type = UPLOADED_FILE`.

### 2.12 Adding External Video Links
- **Actor:** Authenticated Administrator
- **Main Flow:**
  1. Within a game's Video Gallery section, admin chooses "Add External Video Link".
  2. Admin enters the external URL (and optional title/thumbnail).
  3. System validates URL syntax and protocol (`http`/`https` only; rejects unsafe schemes) and verifies it against supported URL rules.
  4. System saves the item to the game's ordered video gallery with `source_type = EXTERNAL_URL`.

### 2.13 Managing Administrators
- **Actor:** `Super Admin`
- **Preconditions:** Actor has `Super Admin` role. (`Admin` role is denied access.)
- **Main Flow:**
  1. `Super Admin` navigates to "Administrators".
  2. **Create:** Enters unique `username`, initial `password` (meeting complexity rules), `role` (`Super Admin` or `Admin`), and active status.
  3. **Edit / Role Change:** Updates an administrator's role, active status, or resets their password.
  4. **Deactivate / Delete:** Deactivates or removes an administrator account.
- **Error Flow:** System blocks self-demotion or deletion if the target is the last remaining active `Super Admin` (`BR-008`).
