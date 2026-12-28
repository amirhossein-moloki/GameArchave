-- Game Companies / Studios & Publishers
CREATE TABLE IF NOT EXISTS companies (
    id BIGSERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name_fa TEXT NOT NULL,
    name_en TEXT NOT NULL,
    description_fa TEXT NOT NULL DEFAULT '',
    description_en TEXT NOT NULL DEFAULT '',
    banner_path TEXT,
    logo_path TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE games
    ADD COLUMN IF NOT EXISTS company_id BIGINT REFERENCES companies(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_games_company_id ON games(company_id);

INSERT INTO companies (slug, name_fa, name_en, description_fa, description_en, display_order)
VALUES
    ('santa-monica-studio', 'استودیو سانتا مونیکا', 'Santa Monica Studio', 'استودیوی اختصاصی سونی و سازنده سری افسانه‌ای God of War.', 'PlayStation Studios developer behind the iconic God of War series.', 1),
    ('naughty-dog', 'ناتی داگ', 'Naughty Dog', 'سازنده عناوین داستان‌محور The Last of Us و Uncharted.', 'Acclaimed PlayStation studio behind The Last of Us and Uncharted.', 2),
    ('insomniac-games', 'اینسامنیاک گیمز', 'Insomniac Games', 'خالق سری Marvel''s Spider-Man و Ratchet & Clank.', 'PlayStation studio behind Marvel''s Spider-Man and Ratchet & Clank.', 3),
    ('guerrilla-games', 'گوریلا گیمز', 'Guerrilla Games', 'سازنده دنیای پساآخرالزمانی و بصری Horizon.', 'Creators of the Horizon universe for PlayStation.', 4),
    ('fromsoftware', 'فرام‌سافت‌ور', 'FromSoftware', 'استودیوی پیشرو در سبک اکشن نقش‌آفرینی و سولزلایک.', 'Renowned Japanese studio behind Elden Ring and Bloodborne.', 5),
    ('capcom', 'کپکام', 'Capcom', 'ناشر و سازنده سری محبوب Resident Evil و عناوین اکشن.', 'Legendary Japanese publisher of Resident Evil and Devil May Cry.', 6),
    ('cd-projekt-red', 'سی‌دی پراجکت رد', 'CD Projekt Red', 'سازنده بازی‌های نقش‌آفرینی جهان‌باز Cyberpunk 2077 و The Witcher.', 'Open-world RPG studio behind Cyberpunk 2077 and The Witcher.', 7),
    ('square-enix', 'اسکوئر انیکس', 'Square Enix', 'ناشر و سازنده فرنچایز تاریخی Final Fantasy.', 'Creator and publisher of the Final Fantasy franchise.', 8),
    ('kojima-productions', 'کوجیما پروداکشنز', 'Kojima Productions', 'استودیوی مستقل هیدئو کوجیما و سازنده Death Stranding.', 'Independent studio led by Hideo Kojima, creators of Death Stranding.', 9),
    ('housemarque', 'هاوس‌مارک', 'Housemarque', 'استودیوی تخصصی اکشن آرکید و سازنده Returnal.', 'PlayStation Studios arcade-action developer behind Returnal.', 10),
    ('sucker-punch', 'ساکر پانچ', 'Sucker Punch Productions', 'سازنده Ghost of Tsushima و سری inFAMOUS.', 'PlayStation Studios developer of Ghost of Tsushima.', 11),
    ('team-asobi', 'تیم آسوبی', 'Team Asobi', 'خالق Astro Bot و تجربه‌های خلاقانه DualSense.', 'PlayStation studio behind Astro Bot.', 12),
    ('polyphony-digital', 'پولیفونی دیجیتال', 'Polyphony Digital', 'سازنده شبیه‌ساز مسابقه‌ای Gran Turismo.', 'PlayStation Studios creator of Gran Turismo.', 13),
    ('bluepoint-games', 'بلوپوینت گیمز', 'Bluepoint Games', 'استودیوی تخصصی بازسازی‌های نسل نهمی مانند Demon''s Souls.', 'PlayStation studio specializing in Demon''s Souls and technical remakes.', 14)
ON CONFLICT (slug) DO NOTHING;

-- Assign seeded games to their studios when company_id is not set yet
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug = 'god-of-war-ragnarok' AND c.slug = 'santa-monica-studio';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug IN ('elden-ring', 'bloodborne') AND c.slug = 'fromsoftware';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug = 'astro-bot' AND c.slug = 'team-asobi';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug IN ('marvels-spider-man-2', 'catalog-game-011') AND c.slug = 'insomniac-games';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug = 'gran-turismo-7' AND c.slug = 'polyphony-digital';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug IN ('catalog-game-001', 'catalog-game-002') AND c.slug = 'naughty-dog';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug = 'catalog-game-003' AND c.slug = 'sucker-punch';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug IN ('catalog-game-004', 'catalog-game-005') AND c.slug = 'guerrilla-games';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug = 'catalog-game-006' AND c.slug = 'cd-projekt-red';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug IN ('catalog-game-007', 'catalog-game-008') AND c.slug = 'capcom';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug = 'catalog-game-009' AND c.slug = 'bluepoint-games';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug = 'catalog-game-010' AND c.slug = 'housemarque';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug = 'catalog-game-012' AND c.slug = 'kojima-productions';
UPDATE games g SET company_id = c.id FROM companies c WHERE g.company_id IS NULL AND g.slug IN ('catalog-game-013', 'catalog-game-014') AND c.slug = 'square-enix';
