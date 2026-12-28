mod common;

use phonepro::error::AppError;
use phonepro::filters::GameFilterQuery;
use phonepro::media::{parse_external_video_url, LocalStorage, MediaStorage, UploadKind};
use phonepro::models::GameStatus;
use phonepro::services::{admin, game, store, taxonomy};

const MINIMAL_PNG: &[u8] = &[
    0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00, 0x00, 0x0D, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xDE, 0x00, 0x00, 0x00, 0x0C, 0x49, 0x44, 0x41, 0x54, 0x08, 0xD7, 0x63, 0x60, 0x60, 0xF8, 0x0F,
    0x00, 0x01, 0x04, 0x01, 0x00, 0x5E, 0x7C, 0xD0, 0x0B, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4E,
    0x44, 0xAE, 0x42, 0x60, 0x82,
];

#[tokio::test]
async fn test_master_ps4_ps5_constraints_and_store_filtering() {
    let h = common::setup_test_harness().await;
    admin::ensure_initial_super_admin(&h.pool, &h.config)
        .await
        .unwrap();
    let (super_auth, _) =
        admin::login_admin(&h.pool, &h.config, "superadmin", "SuperAdmin123!")
            .await
            .unwrap();

    let platforms = taxonomy::list_platforms(&h.pool, &h.redis, true)
        .await
        .unwrap();
    let ps4_id = platforms.iter().find(|p| p.code == "ps4").unwrap().id;
    let ps5_id = platforms.iter().find(|p| p.code == "ps5").unwrap().id;

    let cat_id = taxonomy::create_category(
        &h.pool,
        &h.redis,
        &super_auth,
        "action",
        "اکشن",
        "توضیح",
        "Action",
        "Desc",
        None,
        1,
        true,
    )
    .await
    .unwrap();

    // PS5-only master game
    let ps5_only_game_id = game::create_game(
        &h.pool,
        &super_auth,
        game::GameWriteInput {
            slug: "astro-bot".to_string(),
            title_fa: "آسترو بات".to_string(),
            description_fa: "انحصاری PS5".to_string(),
            title_en: "Astro Bot".to_string(),
            description_en: "PS5 exclusive".to_string(),
            ps4_cover_path: None,
            ps5_cover_path: Some("covers/astro.png".to_string()),
            age_rating_id: None,
            company_id: None,
            release_date: Some("2024-09-06".to_string()),
            status: GameStatus::Published,
            is_featured: true,
            platform_ids: vec![ps5_id],
            category_ids: vec![cat_id],
            game_mode_ids: vec![],
        },
    )
    .await
    .unwrap();

    // Dual-platform master game
    let dual_game_id = game::create_game(
        &h.pool,
        &super_auth,
        game::GameWriteInput {
            slug: "elden-ring".to_string(),
            title_fa: "الدن رینگ".to_string(),
            description_fa: "بازی نقش‌آفرینی".to_string(),
            title_en: "Elden Ring".to_string(),
            description_en: "Action RPG".to_string(),
            ps4_cover_path: Some("covers/er4.png".to_string()),
            ps5_cover_path: Some("covers/er5.png".to_string()),
            age_rating_id: None,
            company_id: None,
            release_date: Some("2022-02-25".to_string()),
            status: GameStatus::Published,
            is_featured: false,
            platform_ids: vec![ps4_id, ps5_id],
            category_ids: vec![cat_id],
            game_mode_ids: vec![],
        },
    )
    .await
    .unwrap();

    let plans = store::list_plans(&h.pool, true).await.unwrap();
    let pro_id = plans.iter().find(|p| p.code == "pro").unwrap().id;
    let st = store::create_store(
        &h.pool,
        &super_auth,
        store::CreateStoreInput {
            slug: "ps-center".to_string(),
            name_fa: "پلی‌استیشن سنتر".to_string(),
            name_en: "PS Center".to_string(),
            plan_id: pro_id,
            owner_email: "owner@pscenter.local".to_string(),
            owner_password: "OwnerPass123!".to_string(),
            owner_username: None,
            payment_method: "manual".to_string(),
            reference_code: "TX-1".to_string(),
            note: "".to_string(),
        },
    )
    .await
    .unwrap();

    let (owner_auth, _) =
        admin::login_admin(&h.pool, &h.config, "owner@pscenter.local", "OwnerPass123!")
            .await
            .unwrap();

    // Cannot enable PS4 on a PS5-only master game
    let err_ps4 = store::upsert_store_game(
        &h.pool,
        &owner_auth,
        st.id,
        ps5_only_game_id,
        true,
        true,
        true,
    )
    .await;
    assert!(matches!(err_ps4, Err(AppError::Validation(_))));

    // Cannot mark is_available = true when both has_ps4 and has_ps5 are false
    let err_none = store::upsert_store_game(
        &h.pool,
        &owner_auth,
        st.id,
        ps5_only_game_id,
        true,
        false,
        false,
    )
    .await;
    assert!(matches!(err_none, Err(AppError::Validation(_))));

    // Valid: enable Astro Bot on PS5, and Elden Ring on PS4 only
    store::upsert_store_game(
        &h.pool,
        &owner_auth,
        st.id,
        ps5_only_game_id,
        true,
        false,
        true,
    )
    .await
    .unwrap();
    store::upsert_store_game(&h.pool, &owner_auth, st.id, dual_game_id, true, true, false)
        .await
        .unwrap();

    // Filter store catalog by platform=ps5 -> only Astro Bot (Elden Ring has has_ps5=false in this store)
    let filter_ps5 = GameFilterQuery::from_raw_pairs(
        &[("platform".to_string(), "ps5".to_string())],
        12,
    );
    let (items, total) =
        game::filter_published_games(&h.pool, &filter_ps5, "en", None, Some(st.id))
            .await
            .unwrap();
    assert_eq!(total, 1);
    assert_eq!(items[0].slug, "astro-bot");
    assert_eq!(items[0].has_ps4, Some(false));
    assert_eq!(items[0].has_ps5, Some(true));
}

#[tokio::test]
async fn test_media_storage_and_external_embeds() {
    let dir = tempfile::tempdir().unwrap();
    let storage = LocalStorage::new(dir.path().to_path_buf());

    // Valid PNG upload
    let saved = storage
        .save("covers", "test.png", Some("image/png"), MINIMAL_PNG, 1024 * 1024, UploadKind::Image)
        .await
        .unwrap();
    assert!(dir.path().join(&saved.relative_path).exists());

    // Invalid magic bytes rejected
    let bad = storage
        .save("covers", "fake.png", Some("image/png"), b"not-a-png", 1024 * 1024, UploadKind::Image)
        .await;
    assert!(matches!(bad, Err(AppError::Validation(_))));

    // Delete works
    storage.delete(&saved.relative_path).await;
    assert!(!dir.path().join(&saved.relative_path).exists());

    // External video URL validation
    let yt = parse_external_video_url("https://youtu.be/EE-4GvjKcfs").unwrap();
    assert_eq!(yt.provider, "youtube");
    let ap = parse_external_video_url("https://www.aparat.com/v/abc123").unwrap();
    assert_eq!(ap.provider, "aparat");
    let vm = parse_external_video_url("https://vimeo.com/1234567").unwrap();
    assert_eq!(vm.provider, "vimeo");
    assert!(parse_external_video_url("https://evil.example.com/v/123").is_err());
}
