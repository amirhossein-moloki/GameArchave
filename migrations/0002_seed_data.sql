-- 0002_seed_data.sql
-- Initial seed data for languages, roles, platforms, age ratings, game modes, and website settings

INSERT INTO languages (code, name, native_name, direction, is_active, is_default) VALUES
    ('fa', 'Persian', 'فارسی', 'rtl', TRUE, TRUE),
    ('en', 'English', 'English', 'ltr', TRUE, FALSE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO roles (code, name) VALUES
    ('super_admin', 'Super Admin'),
    ('admin', 'Admin')
ON CONFLICT (code) DO NOTHING;

INSERT INTO platforms (code, name, is_active, display_order, created_at, updated_at) VALUES
    ('ps4', 'PlayStation 4', TRUE, 1, NOW(), NOW()),
    ('ps5', 'PlayStation 5', TRUE, 2, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;

INSERT INTO age_ratings (code, label, minimum_age, is_active, display_order) VALUES
    ('pegi-3', 'PEGI 3', 3, TRUE, 1),
    ('pegi-7', 'PEGI 7', 7, TRUE, 2),
    ('pegi-12', 'PEGI 12', 12, TRUE, 3),
    ('pegi-16', 'PEGI 16', 16, TRUE, 4),
    ('pegi-18', 'PEGI 18', 18, TRUE, 5)
ON CONFLICT (code) DO NOTHING;

INSERT INTO game_modes (code, is_active, display_order) VALUES
    ('single_player', TRUE, 1),
    ('multiplayer', TRUE, 2),
    ('co_op', TRUE, 3),
    ('online_co_op', TRUE, 4),
    ('local_co_op', TRUE, 5),
    ('split_screen', TRUE, 6),
    ('online_multiplayer', TRUE, 7),
    ('local_multiplayer', TRUE, 8)
ON CONFLICT (code) DO NOTHING;

INSERT INTO game_mode_translations (game_mode_id, language_code, name)
SELECT id, 'en', CASE code
    WHEN 'single_player' THEN 'Single Player'
    WHEN 'multiplayer' THEN 'Multiplayer'
    WHEN 'co_op' THEN 'Co-op'
    WHEN 'online_co_op' THEN 'Online Co-op'
    WHEN 'local_co_op' THEN 'Local Co-op'
    WHEN 'split_screen' THEN 'Split Screen'
    WHEN 'online_multiplayer' THEN 'Online Multiplayer'
    WHEN 'local_multiplayer' THEN 'Local Multiplayer'
END FROM game_modes
ON CONFLICT (game_mode_id, language_code) DO NOTHING;

INSERT INTO game_mode_translations (game_mode_id, language_code, name)
SELECT id, 'fa', CASE code
    WHEN 'single_player' THEN 'تک‌نفره'
    WHEN 'multiplayer' THEN 'چندنفره'
    WHEN 'co_op' THEN 'همکاری (Co-op)'
    WHEN 'online_co_op' THEN 'همکاری آنلاین'
    WHEN 'local_co_op' THEN 'همکاری محلی'
    WHEN 'split_screen' THEN 'صفحه تقسیم‌شده'
    WHEN 'online_multiplayer' THEN 'چندنفره آنلاین'
    WHEN 'local_multiplayer' THEN 'چندنفره محلی'
END FROM game_modes
ON CONFLICT (game_mode_id, language_code) DO NOTHING;

-- Website settings: is_sensitive = FALSE (General, Admin + Super Admin), is_sensitive = TRUE (Super Admin only)
INSERT INTO website_settings (key, value, is_sensitive, updated_at) VALUES
    ('site_name_fa', 'کاتالوگ بازی‌های پلی‌استیشن', FALSE, NOW()),
    ('site_name_en', 'PlayStation Game Catalog', FALSE, NOW()),
    ('site_description_fa', 'مرجع معرفی و بررسی بازی‌های PS4 و PS5', FALSE, NOW()),
    ('site_description_en', 'Discover and explore PlayStation 4 and PlayStation 5 games', FALSE, NOW()),
    ('logo_path', '', FALSE, NOW()),
    ('favicon_path', '', FALSE, NOW()),
    ('games_per_page', '12', FALSE, NOW()),
    ('featured_limit', '6', FALSE, NOW()),
    ('default_language', 'fa', TRUE, NOW()),
    ('maintenance_mode', 'false', TRUE, NOW())
ON CONFLICT (key) DO NOTHING;
