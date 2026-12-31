"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { GameCard } from "@/components/storefront/game-card";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { formatNumber, mediaUrl } from "@/lib/format";
import type {
  GameDetailResponse,
  LikeState,
  PaginatedGamesResponse,
  StoreCompanySummary,
  StoreInfoResponse,
} from "@/lib/types";

interface StorefrontCatalogProps {
  store: StoreInfoResponse;
  companies: StoreCompanySummary[];
  initialGames: PaginatedGamesResponse;
  featuredGames: PaginatedGamesResponse;
}

export function StorefrontCatalog({
  store,
  companies,
  initialGames,
  featuredGames,
}: StorefrontCatalogProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const qParam = searchParams.get("q") ?? "";
  const platformParam = searchParams.get("platform") ?? "";
  const categoryParam = searchParams.get("category") ?? "";
  const pageParam = Number(searchParams.get("page") ?? "1") || 1;
  const queryString = searchParams.toString();

  const { data: gamesData = initialGames, isFetching } = useQuery({
    queryKey: ["store-games", store.slug, queryString],
    queryFn: () =>
      apiFetch<PaginatedGamesResponse>(
        `/api/stores/${store.slug}/games${queryString ? `?${queryString}` : ""}`,
        { csrf: "none" },
      ),
    initialData: queryString === "" ? initialGames : undefined,
  });

  // Hero carousel uses featured games (fallback to first catalog games)
  const heroPool = (
    featuredGames.items.length > 0 ? featuredGames.items : initialGames.items
  ).slice(0, 3);
  const [heroIdx, setHeroIdx] = useState(0);
  const activeHero = heroPool[heroIdx] ?? heroPool[0] ?? null;
  const [heroLikedMap, setHeroLikedMap] = useState<Record<number, boolean>>({});

  // Fetch active hero game's detail to use its widescreen 16:9 screenshot instead of cropping a vertical cover
  const { data: heroDetail } = useQuery({
    queryKey: ["hero-detail", store.slug, activeHero?.slug],
    queryFn: () =>
      apiFetch<GameDetailResponse>(
        `/api/stores/${store.slug}/games/${activeHero!.slug}`,
        { csrf: "none" },
      ),
    enabled: Boolean(activeHero?.slug),
    staleTime: 5 * 60_000,
  });

  const heroLiked = activeHero
    ? (heroLikedMap[activeHero.id] ?? activeHero.is_liked)
    : false;

  const heroLikeMutation = useMutation({
    mutationFn: ({ id, nextLiked }: { id: number; nextLiked: boolean }) =>
      apiFetch<LikeState>(`/api/stores/${store.slug}/games/${id}/like`, {
        method: nextLiked ? "POST" : "DELETE",
        csrf: "guest",
      }),
    onMutate: ({ id, nextLiked }) => {
      setHeroLikedMap((prev) => ({ ...prev, [id]: nextLiked }));
    },
    onSuccess: (data) => {
      setHeroLikedMap((prev) => ({ ...prev, [data.game_id]: data.liked }));
      void queryClient.invalidateQueries({
        queryKey: ["store-favorites", store.slug],
      });
    },
  });

  // PS5 exclusives strip (up to 4 compact horizontal cards matching Stitch _2)
  const ps5Spotlight = (
    featuredGames.items.length >= 4
      ? featuredGames.items
      : initialGames.items.filter(
          (g) => g.has_ps5 ?? g.platforms.some((p) => p.code.toLowerCase() === "ps5"),
        )
  ).slice(0, 4);

  function updateParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, val] of Object.entries(patch)) {
      if (!val) next.delete(key);
      else next.set(key, val);
    }
    if (!("page" in patch)) next.delete("page");
    const qs = next.toString();
    router.push(`/${store.slug}${qs ? `?${qs}` : ""}#catalog`, {
      scroll: false,
    });
  }

  const customBanner = store.entitlements.allow_custom_banner
    ? mediaUrl(store.customization.hero_banner_path)
    : null;

  const heroCoverPath = activeHero
    ? (activeHero.ps5_cover_path ?? activeHero.ps4_cover_path)
    : null;
  const heroCoverUrl = heroCoverPath ? mediaUrl(heroCoverPath) : null;

  // Prefer a real widescreen screenshot from the game's gallery (never treat the portrait cover itself as a backdrop)
  const heroScreenshotPath =
    heroDetail?.detail.summary.slug === activeHero?.slug
      ? (heroDetail?.detail.images.find(
          (img) => img.file_path && img.file_path !== heroCoverPath,
        )?.file_path ?? null)
      : null;
  const heroBackdropUrl = heroScreenshotPath
    ? mediaUrl(heroScreenshotPath)
    : customBanner;

  const hasFilters = Boolean(qParam || platformParam || categoryParam);
  const storeLogoUrl = mediaUrl(store.logo_path);
  const introTitle =
    store.customization.hero_title_fa?.trim() ||
    `ویترین دیجیتال بازی‌های ${store.name_fa}`;
  const introSubtitle =
    store.customization.hero_subtitle_fa?.trim() ||
    "اینجا خرید آنلاین انجام نمی‌شود؛ بازی‌های دلخواه PS4 و PS5 را انتخاب کنید تا لیست آماده نصب را یک‌جا برای فروشگاه بفرستید.";

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col gap-6 sm:gap-8">
      {/* 0. Store Intro & How-It-Works Header */}
      <section className="rounded-xl border border-outline-variant bg-surface-low px-4 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          {storeLogoUrl ? (
            <img
              src={storeLogoUrl}
              alt={store.name_fa}
              className="h-12 w-12 sm:h-14 sm:w-14 rounded-lg object-cover border border-outline-variant bg-surface-container shrink-0"
            />
          ) : (
            <span
              className="inline-flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-lg text-white shrink-0 border border-accent/40"
              style={{ backgroundColor: "var(--store-primary, #0068cc)" }}
            >
              <Gamepad2 className="h-6 w-6" />
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-extrabold text-on-surface leading-snug">
              {introTitle}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-on-surface-variant leading-relaxed">
              {introSubtitle}
            </p>
          </div>
        </div>

        <ol className="grid grid-cols-3 gap-2 shrink-0 text-[11px] sm:text-xs">
          <li className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-2 flex flex-col gap-0.5 text-center sm:text-right">
            <span className="font-extrabold text-accent">۱. انتخاب بازی</span>
            <span className="text-[10px] text-on-surface-variant">از کاتالوگ فروشگاه</span>
          </li>
          <li className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-2 flex flex-col gap-0.5 text-center sm:text-right">
            <span className="font-extrabold text-accent">۲. لیست من</span>
            <span className="text-[10px] text-on-surface-variant">ذخیره عناوین دلخواه</span>
          </li>
          <li className="rounded-lg border border-outline-variant bg-surface-container px-2.5 py-2 flex flex-col gap-0.5 text-center sm:text-right">
            <span className="font-extrabold text-accent">۳. ارسال لیست</span>
            <span className="text-[10px] text-on-surface-variant">در پیام‌رسان فروشگاه</span>
          </li>
        </ol>
      </section>

      {/* 1. Epic-Style Hero Showcase Split (matching Stitch _2) */}
      {activeHero ? (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
          {/* Right (main banner) */}
          <div className="lg:col-span-9 relative overflow-hidden rounded-md border border-outline-variant bg-surface-low min-h-[340px] sm:min-h-[420px] flex flex-col-reverse sm:flex-row sm:items-end sm:justify-between">
            {heroBackdropUrl ? (
              <img
                src={heroBackdropUrl}
                alt={activeHero.title}
                className="absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-300"
              />
            ) : heroCoverUrl ? (
              <img
                src={heroCoverUrl}
                alt=""
                aria-hidden
                className="absolute inset-0 w-full h-full object-cover object-center scale-110 blur-2xl opacity-50 transition-opacity duration-300"
              />
            ) : (
              <div
                aria-hidden
                className="absolute inset-0 bg-gradient-to-l from-primary-container/35 via-surface-container to-surface-low"
              />
            )}
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-[#0b0b0e] via-[#0b0b0e]/45 to-transparent"
            />
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-l from-[#0b0b0e]/90 via-[#0b0b0e]/45 to-transparent"
            />

            <div className="relative z-10 p-5 sm:p-9 max-w-xl w-full">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span
                  dir="ltr"
                  className="rounded bg-accent px-2 py-0.5 text-[11px] font-extrabold text-on-primary"
                >
                  {activeHero.has_ps5 && activeHero.has_ps4
                    ? "PS5 / PS4"
                    : activeHero.has_ps5
                      ? "PS5"
                      : "PS4"}
                </span>
                {activeHero.company_name ? (
                  <span className="rounded bg-surface-container/90 border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-on-surface">
                    {activeHero.company_name}
                  </span>
                ) : null}
              </div>

              <h2 className="font-display text-3xl sm:text-5xl text-white leading-[1.15]">
                {activeHero.title}
              </h2>

              <p className="mt-3 text-sm sm:text-[15px] text-on-surface/85 leading-relaxed line-clamp-2">
                {activeHero.description ||
                  store.customization.hero_subtitle_fa ||
                  "موجود در کاتالوگ فروشگاه برای مشاهده جزئیات و افزودن به لیست نصب."}
              </p>

              <div className="mt-5 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
                <Button
                  size="lg"
                  className="w-full sm:w-auto text-xs sm:text-sm whitespace-nowrap"
                  variant={heroLiked ? "secondary" : "primary"}
                  loading={heroLikeMutation.isPending}
                  onClick={() =>
                    heroLikeMutation.mutate({
                      id: activeHero.id,
                      nextLiked: !heroLiked,
                    })
                  }
                >
                  {heroLiked ? (
                    <>
                      <Check className="h-4 w-4 text-accent shrink-0" />
                      در لیست من
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4 shrink-0" />
                      افزودن به لیست
                    </>
                  )}
                </Button>

                <Link href={`/${store.slug}/games/${activeHero.slug}`} className="w-full sm:w-auto">
                  <Button
                    size="lg"
                    variant="secondary"
                    className="w-full sm:w-auto text-xs sm:text-sm bg-surface-container/90 backdrop-blur-sm whitespace-nowrap"
                  >
                    معرفی کامل بازی
                  </Button>
                </Link>
              </div>
            </div>

            {/* When only a vertical cover exists (no 16:9 screenshot), showcase the uncropped box art on mobile & desktop */}
            {!heroBackdropUrl && heroCoverUrl ? (
              <div className="relative z-10 flex items-center justify-center sm:justify-start self-center pt-6 px-5 sm:pt-0 sm:px-0 sm:pl-8 lg:pl-12 sm:py-6 shrink-0">
                <div className="w-[156px] sm:w-[180px] lg:w-[210px] aspect-[3/4] rounded-md overflow-hidden border border-white/15 bg-surface-lowest shadow-2xl shadow-black/60">
                  <img
                    src={heroCoverUrl}
                    alt={activeHero.title}
                    className="w-full h-full object-cover object-top"
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Left: Vertical Stack of 3 Featured Games (stacked vertically on mobile matching _24) */}
          <div className="lg:col-span-3 flex flex-col gap-3">
            {heroPool.map((item, idx) => {
              const thumb = mediaUrl(item.ps5_cover_path ?? item.ps4_cover_path);
              const active = idx === heroIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setHeroIdx(idx)}
                  className={`flex-1 flex items-center gap-3 rounded-md p-3 text-right border transition-colors cursor-pointer ${
                    active
                      ? "bg-surface-container border-accent"
                      : "bg-surface-low border-outline-variant hover:bg-surface-container/70"
                  }`}
                >
                  <span className="shrink-0 h-16 w-12 rounded overflow-hidden bg-surface-lowest border border-outline-variant">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={item.title}
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <span className="w-full h-full flex items-center justify-center text-outline">
                        <Gamepad2 className="h-4 w-4" />
                      </span>
                    )}
                  </span>
                  <span className="flex flex-col min-w-0">
                    <span className="text-[11px] font-bold text-accent">
                      {idx === 0
                        ? "منتخب اول"
                        : item.has_ps5
                          ? "تازه‌ترین PS5"
                          : "پیشنهاد فروشگاه"}
                    </span>
                    <span className="mt-0.5 text-sm font-bold text-on-surface line-clamp-1">
                      {item.title}
                    </span>
                    <span className="text-[11px] text-on-surface-variant truncate">
                      {item.company_name ?? "PlayStation"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* 2. PS5 Exclusives / Spotlight 4-Card Horizontal Strip (matching Stitch _2) */}
      {ps5Spotlight.length > 0 ? (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg sm:text-xl font-extrabold text-on-surface">
                انحصاری‌های ویژه PS5
              </h2>
              <span className="rounded bg-primary-container px-2 py-0.5 text-[11px] font-bold text-white">
                نسل نهم
              </span>
            </div>
            <button
              type="button"
              onClick={() => updateParams({ platform: "ps5" })}
              className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline cursor-pointer"
            >
              مشاهده همه
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {ps5Spotlight.map((game) => {
              const thumb = mediaUrl(game.ps5_cover_path ?? game.ps4_cover_path);
              return (
                <Link
                  key={game.id}
                  href={`/${store.slug}/games/${game.slug}`}
                  className="group flex items-center gap-3.5 rounded-md bg-surface-low border border-outline-variant p-3 hover:border-accent/60 transition-colors"
                >
                  <div className="shrink-0 h-24 w-[68px] rounded overflow-hidden bg-surface-lowest border border-outline-variant">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={game.title}
                        className="w-full h-full object-cover object-top transition-transform duration-200 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-outline">
                        <Gamepad2 className="h-5 w-5" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[10px] font-bold text-accent">
                      PS5 انحصاری
                    </span>
                    <h3 className="mt-1 text-sm font-bold text-on-surface line-clamp-1 group-hover:text-accent transition-colors">
                      {game.title}
                    </h3>
                    <span className="mt-0.5 text-[11px] text-on-surface-variant truncate">
                      {game.company_name ?? "Sony"}{" "}
                      {game.release_date ? `• ${game.release_date.slice(0, 4)}` : ""}
                    </span>
                    <span className="mt-2.5 text-[11px] font-bold text-accent">
                      معرفی بازی
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* 3. Full Catalog Grid (matching Stitch _2) */}
      <section id="catalog" className="scroll-mt-20 flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-outline-variant pb-4">
          <div className="flex items-baseline gap-2.5">
            <h2 className="text-lg sm:text-xl font-extrabold text-on-surface">
              کاتالوگ کامل بازی‌ها
            </h2>
            <span className="text-xs text-on-surface-variant">
              {formatNumber(gamesData.total_count)} عنوان
            </span>
            {isFetching ? (
              <span className="text-xs text-accent">در حال بارگذاری...</span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => updateParams({ platform: null, category: null, q: null })}
              className={`h-8 px-3.5 rounded text-xs font-bold border transition-colors cursor-pointer ${
                !hasFilters
                  ? "bg-accent text-on-primary border-accent"
                  : "bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface"
              }`}
            >
              همه بازی‌ها
            </button>

            {store.taxonomies.platforms.map((p) => {
              const active = platformParam === p.code;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => updateParams({ platform: active ? null : p.code })}
                  className={`h-8 px-3.5 rounded text-xs font-bold border transition-colors cursor-pointer ${
                    active
                      ? "bg-accent text-on-primary border-accent"
                      : "bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface"
                  }`}
                >
                  {p.code.toUpperCase()}
                </button>
              );
            })}

            <select
              aria-label="فیلتر سبک"
              value={categoryParam}
              onChange={(e) => updateParams({ category: e.target.value || null })}
              className="h-8 rounded bg-surface-container px-3 text-xs font-semibold text-on-surface border border-outline-variant focus:outline-none focus:border-accent"
            >
              <option value="">همه سبک‌ها</option>
              {store.taxonomies.categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name_fa}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Optional compact studio links strip */}
        {companies.length > 0 ? (
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            <Link
              href={`/${store.slug}/companies`}
              className="shrink-0 h-7 inline-flex items-center rounded bg-primary-container/80 px-2.5 text-[11px] font-bold text-white hover:opacity-90 transition-opacity"
            >
              همه کمپانی‌ها
            </Link>
            {companies.map((c) => (
              <Link
                key={c.id}
                href={`/${store.slug}/companies/${c.slug}`}
                className="shrink-0 h-7 inline-flex items-center gap-1.5 rounded bg-surface-low border border-outline-variant px-2.5 text-[11px] font-semibold text-on-surface-variant hover:text-on-surface hover:border-accent/60 transition-colors"
              >
                <span>{c.name_fa}</span>
                <span className="text-outline">({formatNumber(c.game_count)})</span>
              </Link>
            ))}
          </div>
        ) : null}

        {gamesData.items.length === 0 ? (
          <div className="rounded-md bg-surface-low border border-outline-variant p-12 text-center">
            <p className="text-sm font-semibold text-on-surface">
              بازی‌ای مطابق فیلترهای انتخاب‌شده پیدا نشد.
            </p>
            {hasFilters ? (
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => router.push(`/${store.slug}#catalog`)}
              >
                پاک کردن فیلترها
              </Button>
            ) : null}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {gamesData.items.map((game) => (
              <GameCard key={game.id} storeSlug={store.slug} game={game} />
            ))}
          </div>
        )}

        {gamesData.total_pages > 1 ? (
          <div className="flex items-center justify-center gap-2 pt-3">
            <Button
              variant="secondary"
              size="sm"
              disabled={pageParam <= 1}
              onClick={() => updateParams({ page: String(pageParam - 1) })}
            >
              <ChevronRight className="h-4 w-4" />
              قبلی
            </Button>
            <span className="px-3 text-xs font-semibold text-on-surface-variant">
              صفحه {formatNumber(gamesData.page)} از{" "}
              {formatNumber(gamesData.total_pages)}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={pageParam >= gamesData.total_pages}
              onClick={() => updateParams({ page: String(pageParam + 1) })}
            >
              بعدی
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
