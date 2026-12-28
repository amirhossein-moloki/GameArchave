use std::path::Path;

use sqlx::PgPool;

use crate::auth::{create_guest_session, hash_password};
use crate::cache::RedisService;
use crate::config::AppConfig;
use crate::error::AppResult;
use crate::models::{GameStatus, RoleCode};
use crate::services::{admin, game, like, store, taxonomy};

/// Minimal valid 1x1 PNG (67 bytes) so seeded covers/gallery images render without 404s.
const MINIMAL_PNG: &[u8] = &[
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0x60, 0x60, 0xF8, 0x0F,
    0x00, 0x01, 0x04, 0x01, 0x00, 0x5E, 0x7C, 0xD0, 0x0B, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E,
    0x44, 0xAE, 0x42, 0x60, 0x82,
];

async fn ensure_demo_png(uploads_dir: &Path, rel_path: &str) -> AppResult<String> {
    let full = uploads_dir.join(rel_path);
    if let Some(parent) = full.parent() {
        let _ = tokio::fs::create_dir_all(parent).await;
    }
    if !full.exists() {
        let _ = tokio::fs::write(&full, MINIMAL_PNG).await;
    }
    Ok(rel_path.to_string())
}

/// Seeds sample categories, games, covers, gallery media, demo stores, store_games, and likes idempotently.
pub async fn seed_demo_data(pool: &PgPool, config: &AppConfig, redis: &RedisService) -> AppResult<()> {
    // 1. Ensure demo admins if none exist
    let admin_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM administrators")
        .fetch_one(pool)
        .await?;
    if admin_count == 0 {
        let super_role_id: i64 =
            sqlx::query_scalar("SELECT id FROM roles WHERE code = 'super_admin'")
                .fetch_one(pool)
                .await?;
        let editor_role_id: i64 = sqlx::query_scalar("SELECT id FROM roles WHERE code = 'admin'")
            .fetch_one(pool)
            .await?;

        let super_hash = hash_password("SuperAdmin123!")?;
        let editor_hash = hash_password("EditorPass123!")?;

        sqlx::query(
            "INSERT INTO administrators (username, email, password_hash, role_id, is_active, created_at, updated_at) VALUES ($1, $2, $3, $4, TRUE, NOW(), NOW()) ON CONFLICT DO NOTHING",
        )
        .bind("superadmin")
        .bind("superadmin@phonepro.local")
        .bind(&super_hash)
        .bind(super_role_id)
        .execute(pool)
        .await?;

        sqlx::query(
            "INSERT INTO administrators (username, email, password_hash, role_id, is_active, created_at, updated_at) VALUES ($1, $2, $3, $4, TRUE, NOW(), NOW()) ON CONFLICT DO NOTHING",
        )
        .bind("editor")
        .bind("editor@phonepro.local")
        .bind(&editor_hash)
        .bind(editor_role_id)
        .execute(pool)
        .await?;
    }

    // Skip game seeding if games already exist
    let existing_games: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM games")
        .fetch_one(pool)
        .await?;
    if existing_games > 0 {
        return Ok(());
    }

    let actor_id: i64 = sqlx::query_scalar(
        "SELECT a.id FROM administrators a JOIN roles r ON r.id = a.role_id WHERE r.code = 'super_admin' LIMIT 1",
    )
    .fetch_one(pool)
    .await?;
    let actor = crate::auth::AuthAdmin {
        admin_id: actor_id,
        username: "superadmin".to_string(),
        email: Some("superadmin@phonepro.local".to_string()),
        role: RoleCode::SuperAdmin,
        store_id: None,
        session_id: 0,
        csrf_token: String::new(),
    };

    // 2. Categories
    let cats = [
        ("action", "اکشن", "بازی‌های پرهیجان و مبارزه‌ای", "Action", "Fast-paced action games", 1),
        ("rpg", "نقش‌آفرینی", "ماجراجویی‌های عمیق و داستانی", "RPG", "Role-playing adventures", 2),
        ("adventure", "ماجراجویی", "کاوش در جهان‌های بزرگ", "Adventure", "Story-driven exploration", 3),
        ("sports", "ورزشی", "شبیه‌سازهای ورزشی", "Sports", "Competitive sports titles", 4),
        ("racing", "مسابقه‌ای", "هیجان سرعت و رانندگی", "Racing", "High-speed racing", 5),
        ("horror", "ترسناک", "بقا و وحشت", "Horror", "Survival horror experiences", 6),
    ];
    for (slug, n_fa, d_fa, n_en, d_en, order) in cats {
        let _ = taxonomy::create_category(
            pool, redis, &actor, slug, n_fa, d_fa, n_en, d_en, None, order, true,
        )
        .await;
    }

    let platforms = taxonomy::list_platforms(pool, redis, true).await?;
    let ps4 = platforms.iter().find(|p| p.code == "ps4").unwrap().id;
    let ps5 = platforms.iter().find(|p| p.code == "ps5").unwrap().id;

    let all_cats = taxonomy::list_categories(pool, redis, true).await?;
    let cat_id = |slug: &str| all_cats.iter().find(|c| c.slug == slug).unwrap().id;

    let ratings = taxonomy::list_age_ratings(pool, redis, true).await?;
    let rate_id = |code: &str| ratings.iter().find(|r| r.code == code).unwrap().id;

    let modes = taxonomy::list_game_modes(pool, redis, true).await?;
    let mode_id = |code: &str| modes.iter().find(|m| m.code == code).unwrap().id;

    let c_gow_4 = ensure_demo_png(&config.uploads_dir, "covers/demo-gow-ps4.png").await?;
    let c_gow_5 = ensure_demo_png(&config.uploads_dir, "covers/demo-gow-ps5.png").await?;
    let c_er_4 = ensure_demo_png(&config.uploads_dir, "covers/demo-er-ps4.png").await?;
    let c_er_5 = ensure_demo_png(&config.uploads_dir, "covers/demo-er-ps5.png").await?;
    let c_astro = ensure_demo_png(&config.uploads_dir, "covers/demo-astro-ps5.png").await?;
    let c_sm2 = ensure_demo_png(&config.uploads_dir, "covers/demo-sm2-ps5.png").await?;
    let c_gt7 = ensure_demo_png(&config.uploads_dir, "covers/demo-gt7-ps5.png").await?;
    let c_bb = ensure_demo_png(&config.uploads_dir, "covers/demo-bb-ps4.png").await?;
    let g_img1 = ensure_demo_png(&config.uploads_dir, "gallery/images/demo-shot-1.png").await?;

    // 3. Master Games
    let gow_id = game::create_game(
        pool,
        &actor,
        game::GameWriteInput {
            slug: "god-of-war-ragnarok".to_string(),
            title_fa: "خدای جنگ: رگناروک".to_string(),
            description_fa: "سفر حماسی کریتوس و آترئوس در سرزمین‌های نورس برای رویارویی با رگناروک.".to_string(),
            title_en: "God of War Ragnarök".to_string(),
            description_en: "Embark on an epic Norse journey with Kratos and Atreus as Ragnarök approaches.".to_string(),
            ps4_cover_path: Some(c_gow_4),
            ps5_cover_path: Some(c_gow_5),
            age_rating_id: Some(rate_id("pegi-18")),
            company_id: None,
            release_date: Some("2022-11-09".to_string()),
            status: GameStatus::Published,
            is_featured: true,
            platform_ids: vec![ps4, ps5],
            category_ids: vec![cat_id("action"), cat_id("adventure")],
            game_mode_ids: vec![mode_id("single_player")],
        },
    )
    .await?;
    let _ = game::add_uploaded_media(
        pool, &actor, gow_id, "image", &g_img1, None, "Norse Realm", "God of War screenshot", "image/png", 67,
    ).await;
    let _ = game::add_external_video(
        pool, &actor, gow_id, "https://www.youtube.com/watch?v=EE-4GvjKcfs", "Launch Trailer", None,
    ).await;

    let er_id = game::create_game(
        pool,
        &actor,
        game::GameWriteInput {
            slug: "elden-ring".to_string(),
            title_fa: "الدن رینگ".to_string(),
            description_fa: "جهانی وسیع و فانتزی ساخته هیدتاکا میازاکی و جرج آر. آر. مارتین.".to_string(),
            title_en: "Elden Ring".to_string(),
            description_en: "Rise, Tarnished, and explore the Lands Between in this open-world action RPG.".to_string(),
            ps4_cover_path: Some(c_er_4),
            ps5_cover_path: Some(c_er_5),
            age_rating_id: Some(rate_id("pegi-16")),
            company_id: None,
            release_date: Some("2022-02-25".to_string()),
            status: GameStatus::Published,
            is_featured: true,
            platform_ids: vec![ps4, ps5],
            category_ids: vec![cat_id("action"), cat_id("rpg")],
            game_mode_ids: vec![mode_id("single_player"), mode_id("co_op"), mode_id("online_multiplayer")],
        },
    )
    .await?;

    let astro_id = game::create_game(
        pool,
        &actor,
        game::GameWriteInput {
            slug: "astro-bot".to_string(),
            title_fa: "آسترو بات".to_string(),
            description_fa: "ماجراجویی شاد و خلاقانه اختصاصی PS5 با بهره‌گیری کامل از کنترلر DualSense.".to_string(),
            title_en: "Astro Bot".to_string(),
            description_en: "A joyful PS5 platforming adventure celebrating PlayStation history.".to_string(),
            ps4_cover_path: None,
            ps5_cover_path: Some(c_astro),
            age_rating_id: Some(rate_id("pegi-7")),
            company_id: None,
            release_date: Some("2024-09-06".to_string()),
            status: GameStatus::Published,
            is_featured: true,
            platform_ids: vec![ps5],
            category_ids: vec![cat_id("adventure")],
            game_mode_ids: vec![mode_id("single_player")],
        },
    )
    .await?;

    let sm2_id = game::create_game(
        pool,
        &actor,
        game::GameWriteInput {
            slug: "marvels-spider-man-2".to_string(),
            title_fa: "مرد عنکبوتی ۲".to_string(),
            description_fa: "پیتر پارکر و مایلز مورالز در نیویورک در برابر ونوم و کریون قرار می‌گیرند.".to_string(),
            title_en: "Marvel's Spider-Man 2".to_string(),
            description_en: "Swing across New York as Peter Parker and Miles Morales on PS5.".to_string(),
            ps4_cover_path: None,
            ps5_cover_path: Some(c_sm2),
            age_rating_id: Some(rate_id("pegi-16")),
            company_id: None,
            release_date: Some("2023-10-20".to_string()),
            status: GameStatus::Published,
            is_featured: true,
            platform_ids: vec![ps5],
            category_ids: vec![cat_id("action"), cat_id("adventure")],
            game_mode_ids: vec![mode_id("single_player")],
        },
    )
    .await?;

    let gt7_id = game::create_game(
        pool,
        &actor,
        game::GameWriteInput {
            slug: "gran-turismo-7".to_string(),
            title_fa: "گرن توریسمو ۷".to_string(),
            description_fa: "واقع‌گرایانه‌ترین شبیه‌ساز رانندگی پلی‌استیشن با صدها خودرو و پیست.".to_string(),
            title_en: "".to_string(),
            description_en: "".to_string(),
            ps4_cover_path: None,
            ps5_cover_path: Some(c_gt7),
            age_rating_id: Some(rate_id("pegi-3")),
            company_id: None,
            release_date: Some("2022-03-04".to_string()),
            status: GameStatus::Published,
            is_featured: false,
            platform_ids: vec![ps4, ps5],
            category_ids: vec![cat_id("racing"), cat_id("sports")],
            game_mode_ids: vec![mode_id("single_player"), mode_id("split_screen"), mode_id("online_multiplayer")],
        },
    )
    .await?;

    let bb_id = game::create_game(
        pool,
        &actor,
        game::GameWriteInput {
            slug: "bloodborne".to_string(),
            title_fa: "بلادبورن".to_string(),
            description_fa: "اکشن نقش‌آفرینی گوتیک در شهر نفرین‌شده یارنام.".to_string(),
            title_en: "Bloodborne".to_string(),
            description_en: "Hunt your nightmares in the gothic city of Yharnam.".to_string(),
            ps4_cover_path: Some(c_bb),
            ps5_cover_path: None,
            age_rating_id: Some(rate_id("pegi-18")),
            company_id: None,
            release_date: Some("2015-03-24".to_string()),
            status: GameStatus::Published,
            is_featured: false,
            platform_ids: vec![ps4],
            category_ids: vec![cat_id("action"), cat_id("rpg"), cat_id("horror")],
            game_mode_ids: vec![mode_id("single_player"), mode_id("online_co_op")],
        },
    )
    .await?;

    let _ = game::create_game(
        pool,
        &actor,
        game::GameWriteInput {
            slug: "secret-draft-project".to_string(),
            title_fa: "پروژه پیش‌نویس آزمایشی".to_string(),
            description_fa: "این بازی هنوز منتشر نشده است.".to_string(),
            title_en: "Draft Test Project".to_string(),
            description_en: "".to_string(),
            ps4_cover_path: None,
            ps5_cover_path: None,
            age_rating_id: Some(rate_id("pegi-12")),
            company_id: None,
            release_date: Some("2026-01-01".to_string()),
            status: GameStatus::Draft,
            is_featured: false,
            platform_ids: vec![ps5],
            category_ids: vec![cat_id("action")],
            game_mode_ids: vec![mode_id("single_player")],
        },
    )
    .await;

    // 4. Demo Stores
    let plans = store::list_plans(pool, true).await?;
    let pro_plan_id = plans.iter().find(|p| p.code == "pro").map(|p| p.id).unwrap_or(1);
    let ent_plan_id = plans.iter().find(|p| p.code == "enterprise").map(|p| p.id).unwrap_or(pro_plan_id);

    let store1 = store::create_store(
        pool,
        &actor,
        store::CreateStoreInput {
            slug: "gamezone-tehran".to_string(),
            name_fa: "گیم‌زون تهران".to_string(),
            name_en: "GameZone Tehran".to_string(),
            plan_id: pro_plan_id,
            owner_email: "owner@gamezone.local".to_string(),
            owner_password: "StoreOwner123!".to_string(),
            owner_username: Some("gamezone_owner".to_string()),
            payment_method: "bank_transfer".to_string(),
            reference_code: "DEMO-TX-1001".to_string(),
            note: "Demo Pro store".to_string(),
        },
    )
    .await?;

    let store2 = store::create_store(
        pool,
        &actor,
        store::CreateStoreInput {
            slug: "aria-gaming".to_string(),
            name_fa: "آریا گیمینگ".to_string(),
            name_en: "Aria Gaming".to_string(),
            plan_id: ent_plan_id,
            owner_email: "owner@ariagaming.local".to_string(),
            owner_password: "StoreOwner123!".to_string(),
            owner_username: Some("aria_owner".to_string()),
            payment_method: "card".to_string(),
            reference_code: "DEMO-TX-1002".to_string(),
            note: "Demo Enterprise store".to_string(),
        },
    )
    .await?;

    // Enable games for demo stores
    for (gid, ps4_on, ps5_on) in [
        (gow_id, true, true),
        (er_id, true, true),
        (astro_id, false, true),
        (sm2_id, false, true),
        (gt7_id, true, true),
        (bb_id, true, false),
    ] {
        let _ = store::upsert_store_game(pool, &actor, store1.id, gid, true, ps4_on, ps5_on).await;
        let _ = store::upsert_store_game(pool, &actor, store2.id, gid, true, ps4_on, ps5_on).await;
    }

    // 5. Initial store-scoped likes
    for i in 0..3 {
        let (sid, _) = create_guest_session(pool, config).await?;
        let _ = like::like_game(pool, sid, store1.id, gow_id).await;
        if i < 2 {
            let _ = like::like_game(pool, sid, store1.id, er_id).await;
        }
        if i == 0 {
            let _ = like::like_game(pool, sid, store1.id, astro_id).await;
        }
    }

    let _ = admin::ensure_initial_super_admin(pool, config).await;
    tracing::info!("Demo seed data populated");
    Ok(())
}
