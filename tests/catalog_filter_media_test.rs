use phonepro::auth::create_guest_session;
use phonepro::cache::TtlCache;
use phonepro::config::AppConfig;
use phonepro::db;
use phonepro::error::AppError;
use phonepro::filters::{GameFilterQuery, SortOption};
use phonepro::media::{parse_external_video_url, save_upload, UploadKind};
use phonepro::models::{GameStatus, RoleCode};
use phonepro::services::{admin, game, like, taxonomy};
use tempfile::tempdir;

async fn setup_catalog_env() -> (
    tempfile::TempDir,
    sqlx::SqlitePool,
    AppConfig,
    TtlCache,
    phonepro::auth::AuthAdmin,
    phonepro::auth::AuthAdmin,
) {
    let dir = tempdir().unwrap();
    let db_path = dir.path().join("catalog_test.db");
    let url = format!("sqlite://{}", db_path.display());
    let mut cfg = AppConfig::from_env();
    cfg.uploads_dir = dir.path().join("uploads");
    cfg.initial_super_admin_user = Some("super".to_string());
    cfg.initial_super_admin_password = Some("SuperPass12345".to_string());

    let pool = db::init_pool(&url, 3).await.unwrap();
    let cache = TtlCache::new(60, 64);
    admin::ensure_initial_super_admin(&pool, &cfg).await.unwrap();

    let (super_auth, _) = admin::login_admin(&pool, &cfg, "super", "SuperPass12345")
        .await
        .unwrap();
    admin::create_admin(&pool, &super_auth, "editor", "EditorPass12345", RoleCode::Admin)
        .await
        .unwrap();
    let (editor_auth, _) = admin::login_admin(&pool, &cfg, "editor", "EditorPass12345")
        .await
        .unwrap();

    (dir, pool, cfg, cache, super_auth, editor_auth)
}

#[tokio::test]
async fn test_media_validation_and_external_videos() {
    let dir = tempdir().unwrap();
    let uploads = dir.path().join("uploads");

    // Valid JPEG magic bytes
    let jpeg_bytes = [0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10];
    let saved = save_upload(
        &uploads,
        "covers",
        "cover.jpg",
        Some("image/jpeg"),
        &jpeg_bytes,
        10 * 1024 * 1024,
        UploadKind::Image,
    )
    .await
    .unwrap();
    assert!(saved.relative_path.starts_with("covers/"));
    assert_eq!(saved.mime_type, "image/jpeg");

    // Fake extension with non-JPEG bytes must fail
    let bad = save_upload(
        &uploads,
        "covers",
        "evil.jpg",
        Some("image/jpeg"),
        b"<script>alert(1)</script>",
        10 * 1024 * 1024,
        UploadKind::Image,
    )
    .await;
    assert!(matches!(bad, Err(AppError::Validation(_))));

    // Size limit enforcement
    let oversized = save_upload(
        &uploads,
        "covers",
        "big.jpg",
        Some("image/jpeg"),
        &jpeg_bytes,
        3,
        UploadKind::Image,
    )
    .await;
    assert!(matches!(oversized, Err(AppError::PayloadTooLarge(_))));

    // Valid external video providers
    let yt = parse_external_video_url("https://youtu.be/dQw4w9WgXcQ").unwrap();
    assert_eq!(yt.provider, "youtube");
    assert_eq!(yt.embed_id, "dQw4w9WgXcQ");

    let ap = parse_external_video_url("https://www.aparat.com/v/abc123XYZ").unwrap();
    assert_eq!(ap.provider, "aparat");

    let vm = parse_external_video_url("https://vimeo.com/123456789").unwrap();
    assert_eq!(vm.provider, "vimeo");

    // Arbitrary external domains or javascript: rejected
    assert!(parse_external_video_url("https://evil.example.com/embed/123").is_err());
    assert!(parse_external_video_url("javascript:alert(1)").is_err());
}

#[tokio::test]
async fn test_game_lifecycle_platform_deactivation_and_filtering() {
    let (_dir, pool, cfg, cache, super_auth, editor_auth) = setup_catalog_env().await;

    let platforms = taxonomy::list_platforms(&pool, &cache, false).await.unwrap();
    let ps4_id = platforms.iter().find(|p| p.code == "ps4").unwrap().id;
    let ps5_id = platforms.iter().find(|p| p.code == "ps5").unwrap().id;

    let ratings = taxonomy::list_age_ratings(&pool, &cache, false).await.unwrap();
    let pegi18_id = ratings.iter().find(|r| r.code == "pegi-18").unwrap().id;
    let pegi12_id = ratings.iter().find(|r| r.code == "pegi-12").unwrap().id;

    let modes = taxonomy::list_game_modes(&pool, &cache, false).await.unwrap();
    let single_id = modes.iter().find(|m| m.code == "single_player").unwrap().id;
    let coop_id = modes.iter().find(|m| m.code == "co_op").unwrap().id;

    let cat_action = taxonomy::create_category(
        &pool, &cache, &editor_auth, "action", "اکشن", "بازی‌های اکشن", "Action", "Action games", None, 1, true,
    ).await.unwrap();
    let cat_rpg = taxonomy::create_category(
        &pool, &cache, &editor_auth, "rpg", "نقش‌آفرینی", "بازی‌های نقش‌آفرینی", "RPG", "Role-playing games", None, 2, true,
    ).await.unwrap();

    // 1. Draft without cover is allowed
    let draft_id = game::create_game(
        &pool,
        &editor_auth,
        game::GameWriteInput {
            slug: "secret-draft".to_string(),
            title_fa: "پیش‌نویس".to_string(),
            description_fa: "توضیحات".to_string(),
            title_en: "".to_string(),
            description_en: "".to_string(),
            ps4_cover_path: None,
            ps5_cover_path: None,
            age_rating_id: Some(pegi12_id),
            release_date: Some("2024-05-01".to_string()),
            status: GameStatus::Draft,
            is_featured: false,
            platform_ids: vec![ps5_id],
            category_ids: vec![cat_action],
            game_mode_ids: vec![single_id],
        },
    )
    .await
    .unwrap();

    // Publishing without cover must fail
    assert!(matches!(
        game::set_game_status(&pool, &editor_auth, draft_id, GameStatus::Published).await,
        Err(AppError::Validation(_))
    ));

    // 2. Create 3 published games for filtering tests
    let g1_id = game::create_game(
        &pool,
        &editor_auth,
        game::GameWriteInput {
            slug: "elden-ring".to_string(),
            title_fa: "الدن رینگ".to_string(),
            description_fa: "بازی نقش‌آفرینی فانتزی".to_string(),
            title_en: "Elden Ring".to_string(),
            description_en: "Fantasy action RPG".to_string(),
            ps4_cover_path: Some("covers/er-ps4.jpg".to_string()),
            ps5_cover_path: Some("covers/er-ps5.jpg".to_string()),
            age_rating_id: Some(pegi18_id),
            release_date: Some("2022-02-25".to_string()),
            status: GameStatus::Published,
            is_featured: true,
            platform_ids: vec![ps4_id, ps5_id],
            category_ids: vec![cat_action, cat_rpg],
            game_mode_ids: vec![single_id, coop_id],
        },
    )
    .await
    .unwrap();

    let g2_id = game::create_game(
        &pool,
        &editor_auth,
        game::GameWriteInput {
            slug: "astro-bot".to_string(),
            title_fa: "آسترو بات".to_string(),
            description_fa: "پلتفرمر خانوادگی".to_string(),
            title_en: "Astro Bot".to_string(),
            description_en: "PS5 platformer".to_string(),
            ps4_cover_path: None,
            ps5_cover_path: Some("covers/astro-ps5.jpg".to_string()),
            age_rating_id: Some(pegi12_id),
            release_date: Some("2024-09-06".to_string()),
            status: GameStatus::Published,
            is_featured: true,
            platform_ids: vec![ps5_id],
            category_ids: vec![cat_action],
            game_mode_ids: vec![single_id],
        },
    )
    .await
    .unwrap();

    let _g3_id = game::create_game(
        &pool,
        &editor_auth,
        game::GameWriteInput {
            slug: "bloodborne".to_string(),
            title_fa: "بلادبورن".to_string(),
            description_fa: "اکشن گوتیک".to_string(),
            title_en: "Bloodborne".to_string(),
            description_en: "Gothic action RPG".to_string(),
            ps4_cover_path: Some("covers/bb-ps4.jpg".to_string()),
            ps5_cover_path: None,
            age_rating_id: Some(pegi18_id),
            release_date: Some("2015-03-24".to_string()),
            status: GameStatus::Published,
            is_featured: false,
            platform_ids: vec![ps4_id],
            category_ids: vec![cat_rpg],
            game_mode_ids: vec![single_id, coop_id],
        },
    )
    .await
    .unwrap();

    // 3. Guest session likes & favorites
    let (guest_id, _) = create_guest_session(&pool, &cfg).await.unwrap();
    let like_state = like::like_game(&pool, guest_id, g1_id).await.unwrap();
    assert!(like_state.liked);
    assert_eq!(like_state.like_count, 1);
    let favs = like::list_favorites(&pool, guest_id, "en").await.unwrap();
    assert_eq!(favs.len(), 1);
    assert_eq!(favs[0].slug, "elden-ring");

    // 4. Draft game is never visible publicly
    let (all_pub, total_pub) = game::filter_published_games(
        &pool,
        &GameFilterQuery { page: 1, per_page: 20, ..Default::default() },
        "en",
        Some(guest_id),
    )
    .await
    .unwrap();
    assert_eq!(total_pub, 3);
    assert!(all_pub.iter().all(|g| g.slug != "secret-draft"));

    // 5. Combined filters: platform=ps5 & category=action,rpg & age_rating=18 & mode=co_op & sort=most_liked
    let f = GameFilterQuery::from_raw_pairs(
        &[
            ("platform".into(), "ps5".into()),
            ("category".into(), "action,rpg".into()),
            ("age_rating".into(), "18".into()),
            ("mode".into(), "co_op".into()),
            ("sort".into(), "most_liked".into()),
            ("page".into(), "1".into()),
        ],
        12,
    );
    let (filtered, f_total) = game::filter_published_games(&pool, &f, "en", Some(guest_id))
        .await
        .unwrap();
    assert_eq!(f_total, 1);
    assert_eq!(filtered[0].slug, "elden-ring");

    // 6. Sorting A-Z & Z-A & Oldest & Newest
    let (az, _) = game::filter_published_games(
        &pool,
        &GameFilterQuery { sort: SortOption::Az, page: 1, per_page: 10, ..Default::default() },
        "en",
        None,
    ).await.unwrap();
    assert_eq!(az[0].slug, "astro-bot");

    let (oldest, _) = game::filter_published_games(
        &pool,
        &GameFilterQuery { sort: SortOption::Oldest, page: 1, per_page: 10, ..Default::default() },
        "en",
        None,
    ).await.unwrap();
    assert_eq!(oldest[0].slug, "bloodborne");

    // 7. Search + year filter + empty results
    let search_q = GameFilterQuery::from_raw_pairs(
        &[("q".into(), "Astro".into()), ("year".into(), "2024".into())],
        12,
    );
    let (s_res, s_tot) = game::filter_published_games(&pool, &search_q, "en", None).await.unwrap();
    assert_eq!(s_tot, 1);
    assert_eq!(s_res[0].id, g2_id);

    let empty_q = GameFilterQuery::from_raw_pairs(&[("q".into(), "NonExistentTitleXYZ".into())], 12);
    let (e_res, e_tot) = game::filter_published_games(&pool, &empty_q, "en", None).await.unwrap();
    assert_eq!(e_tot, 0);
    assert!(e_res.is_empty());

    // 8. Platform deactivation preserves existing relationships, blocks new assignments
    taxonomy::update_platform(&pool, &cache, &super_auth, ps4_id, "PlayStation 4", false, 1)
        .await
        .unwrap();
    let er_detail = game::get_published_game_by_slug(&pool, "elden-ring", "en", None).await.unwrap();
    assert!(er_detail.summary.platforms.iter().any(|p| p.code == "ps4"));

    let new_with_inactive = game::create_game(
        &pool,
        &editor_auth,
        game::GameWriteInput {
            slug: "new-ps4-blocked".to_string(),
            title_fa: "تست".to_string(),
            description_fa: "تست".to_string(),
            title_en: "".to_string(),
            description_en: "".to_string(),
            ps4_cover_path: Some("covers/x.jpg".to_string()),
            ps5_cover_path: None,
            age_rating_id: Some(pegi12_id),
            release_date: None,
            status: GameStatus::Draft,
            is_featured: false,
            platform_ids: vec![ps4_id],
            category_ids: vec![cat_action],
            game_mode_ids: vec![single_id],
        },
    ).await;
    assert!(matches!(new_with_inactive, Err(AppError::Validation(_))));

    // 9. Only Super Admin can permanently delete games
    assert!(matches!(
        game::delete_game_permanently(&pool, &cfg.uploads_dir, &editor_auth, draft_id).await,
        Err(AppError::Forbidden)
    ));
    game::delete_game_permanently(&pool, &cfg.uploads_dir, &super_auth, draft_id)
        .await
        .unwrap();
}
