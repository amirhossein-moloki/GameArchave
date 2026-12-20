-- 0002_seed_data.sql
-- Initial seed data for languages, roles, platforms, age ratings, game modes, and website settings

INSERT OR IGNORE INTO languages (code, name, native_name, direction, is_active, is_default) VALUES
    ('fa', 'Persian', 'فارسی', 'rtl', 1, 1),
    ('en', 'English', 'English', 'ltr', 1, 0);

INSERT OR IGNORE INTO roles (code, name) VALUES
    ('super_admin', 'Super Admin'),
    ('admin', 'Admin');

INSERT OR IGNORE INTO platforms (code, name, is_active, display_order, created_at, updated_at) VALUES
    ('ps4', 'PlayStation 4', 1, 1, datetime('now'), datetime('now')),
    ('ps5', 'PlayStation 5', 1, 2, datetime('now'), datetime('now'));

INSERT OR IGNORE INTO age_ratings (code, label, minimum_age, is_active, display_order) VALUES
    ('pegi-3', 'PEGI 3', 3, 1, 1),
    ('pegi-7', 'PEGI 7', 7, 1, 2),
    ('pegi-12', 'PEGI 12', 12, 1, 3),
    ('pegi-16', 'PEGI 16', 16, 1, 4),
    ('pegi-18', 'PEGI 18', 18, 1, 5);

INSERT OR IGNORE INTO game_modes (code, is_active, display_order) VALUES
    ('single_player', 1, 1),
    ('multiplayer', 1, 2),
    ('co_op', 1, 3),
    ('online_co_op', 1, 4),
    ('local_co_op', 1, 5),
    ('split_screen', 1, 6),
    ('online_multiplayer', 1, 7),
    ('local_multiplayer', 1, 8);

INSERT OR IGNORE INTO game_mode_translations (game_mode_id, language_code, name)
SELECT id, 'en', CASE code
    WHEN 'single_player' THEN 'Single Player'
    WHEN 'multiplayer' THEN 'Multiplayer'
    WHEN 'co_op' THEN 'Co-op'
    WHEN 'online_co_op' THEN 'Online Co-op'
    WHEN 'local_co_op' THEN 'Local Co-op'
    WHEN 'split_screen' THEN 'Split Screen'
    WHEN 'online_multiplayer' THEN 'Online Multiplayer'
    WHEN 'local_multiplayer' THEN 'Local Multiplayer'
END FROM game_modes;

INSERT OR IGNORE INTO game_mode_translations (game_mode_id, language_code, name)
SELECT id, 'fa', CASE code
    WHEN 'single_player' THEN 'تک‌نفره'
    WHEN 'multiplayer' THEN 'چندنفره'
    WHEN 'co_op' THEN 'همکاری (Co-op)'
    WHEN 'online_co_op' THEN 'همکاری آنلاین'
    WHEN 'local_co_op' THEN 'همکاری محلی'
    WHEN 'split_screen' THEN 'صفحه تقسیم‌شده'
    WHEN 'online_multiplayer' THEN 'چندنفره آنلاین'
    WHEN 'local_multiplayer' THEN 'چندنفره محلی'
END FROM game_modes;

-- Website settings: is_sensitive = 0 (General, Admin + Super Admin), is_sensitive = 1 (Super Admin only)
INSERT OR IGNORE INTO website_settings (key, value, is_sensitive, updated_at) VALUES
    ('site_name_fa', 'کاتالوگ بازی‌های پلی‌استیشن', 0, datetime('now')),
    ('site_name_en', 'PlayStation Game Catalog', 0, datetime('now')),
    ('site_description_fa', 'مرجع معرفی و بررسی بازی‌های PS4 و PS5', 0, datetime('now')),
    ('site_description_en', 'Discover and explore PlayStation 4 and PlayStation 5 games', 0, datetime('now')),
    ('logo_path', '', 0, datetime('now')),
    ('favicon_path', '', 0, datetime('now')),
    ('games_per_page', '12', 0, datetime('now')),
    ('featured_limit', '6', 0, datetime('now')),
    ('default_language', 'fa', 1, datetime('now')),
    ('maintenance_mode', 'false', 1, datetime('now'));
