"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Gamepad2,
  Heart,
  Play,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { GameCard } from "@/components/storefront/game-card";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { embedVideoUrl, formatJalaliDate, mediaUrl } from "@/lib/format";
import { decodeHtmlEntities } from "@/lib/text";
import type { GameDetail, GameSummary, LikeState } from "@/lib/types";

interface GameDetailViewProps {
  storeSlug: string;
  detail: GameDetail;
  related: GameSummary[];
}

export function GameDetailView({
  storeSlug,
  detail,
  related,
}: GameDetailViewProps) {
  const queryClient = useQueryClient();
  const { summary } = detail;
  const [liked, setLiked] = useState(summary.is_liked);
  const [activeMediaIdx, setActiveMediaIdx] = useState(0);

  const hasPs5 =
    summary.has_ps5 ??
    summary.platforms.some((p) => p.code.toLowerCase() === "ps5");
  const hasPs4 =
    summary.has_ps4 ??
    summary.platforms.some((p) => p.code.toLowerCase() === "ps4");
  const platformLabel =
    hasPs5 && hasPs4 ? "PS5 / PS4" : hasPs5 ? "PS5" : hasPs4 ? "PS4" : "";

  const gallery = [
    ...detail.videos.map((item) => ({
      kind: "video" as const,
      id: `vid-${item.id}`,
      src: embedVideoUrl(item.embed_provider, item.embed_id) ?? item.external_url,
      thumb: mediaUrl(item.thumbnail_path ?? summary.ps5_cover_path ?? summary.ps4_cover_path),
      badge: "تریلر رسمی",
      title: decodeHtmlEntities(item.title || "ویدیوی معرفی بازی"),
    })),
    ...detail.images.map((item) => ({
      kind: "image" as const,
      id: `img-${item.id}`,
      src: mediaUrl(item.file_path ?? item.external_url),
      thumb: mediaUrl(item.thumbnail_path ?? item.file_path ?? item.external_url),
      badge: "تصویر محیط بازی",
      title: decodeHtmlEntities(item.title || item.alt_text || summary.title),
    })),
  ].filter((m) => Boolean(m.src));

  const fallbackCover = mediaUrl(summary.ps5_cover_path ?? summary.ps4_cover_path);
  const activeItem = gallery[activeMediaIdx] ?? null;

  const toggleMutation = useMutation({
    mutationFn: (nextLiked: boolean) =>
      apiFetch<LikeState>(
        `/api/stores/${storeSlug}/games/${summary.id}/like`,
        {
          method: nextLiked ? "POST" : "DELETE",
          csrf: "guest",
        },
      ),
    onMutate: (nextLiked) => {
      const prev = liked;
      setLiked(nextLiked);
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx) setLiked(ctx.prev);
    },
    onSuccess: (data) => {
      setLiked(data.liked);
      void queryClient.invalidateQueries({
        queryKey: ["store-favorites", storeSlug],
      });
    },
  });

  const primaryGenre = detail.categories.map((c) => c.name_fa).join("، ") || "نامشخص";
  const modesText = detail.game_modes.map((m) => m.name_fa).join(" • ") || "تک‌نفره";

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col gap-6">
      {/* 1. Compact Header Card matching Stitch _3 */}
      <section className="rounded-md bg-surface-low border border-outline-variant p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="shrink-0 h-16 w-14 rounded overflow-hidden bg-surface-lowest border border-outline-variant">
            {fallbackCover ? (
              <img
                src={fallbackCover}
                alt={summary.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-outline">
                <Gamepad2 className="h-5 w-5" />
              </div>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-on-surface-variant mb-1">
              <Link href={`/${storeSlug}`} className="text-accent font-semibold hover:underline">
                بازگشت به ویترین
              </Link>
              <span>•</span>
              <span>{primaryGenre}</span>
              {summary.company_name && summary.company_slug ? (
                <>
                  <span>•</span>
                  <Link
                    href={`/${storeSlug}/companies/${summary.company_slug}`}
                    className="text-accent font-semibold hover:underline"
                  >
                    {summary.company_name}
                  </Link>
                </>
              ) : null}
            </div>

            <h1 className="font-display text-xl sm:text-3xl text-on-surface leading-tight truncate">
              {detail.title_fa || summary.title}
              {detail.title_en ? (
                <span className="font-sans text-sm sm:text-lg font-bold text-on-surface-variant mr-2">
                  ({detail.title_en})
                </span>
              ) : null}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {platformLabel ? (
            <span
              dir="ltr"
              className="rounded bg-surface-container border border-outline-variant px-2.5 py-2 text-xs font-extrabold text-accent"
            >
              {platformLabel}
            </span>
          ) : null}

          <Button
            size="md"
            variant={liked ? "primary" : "secondary"}
            loading={toggleMutation.isPending}
            onClick={() => toggleMutation.mutate(!liked)}
          >
            {liked ? (
              <>
                <Check className="h-4 w-4" />
                در لیست من
              </>
            ) : (
              <>
                <Heart className="h-4 w-4" />
                افزودن به لیست من
              </>
            )}
          </Button>
        </div>
      </section>

      {/* 2. Media Player + Vertical Playlist matching Stitch _3 */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 relative aspect-video rounded-md overflow-hidden bg-surface-lowest border border-outline-variant">
          {activeItem ? (
            activeItem.kind === "video" && activeItem.src ? (
              <iframe
                src={activeItem.src}
                title={activeItem.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <img
                src={activeItem.src!}
                alt={activeItem.title}
                className="w-full h-full object-cover"
              />
            )
          ) : fallbackCover ? (
            <img
              src={fallbackCover}
              alt={summary.title}
              className="w-full h-full object-cover opacity-90"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-outline">
              <Gamepad2 className="h-10 w-10 opacity-50" />
              <span className="text-xs">رسانه‌ای برای این بازی ثبت نشده</span>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 flex flex-col gap-3">
          {gallery.length > 0 ? (
            gallery.slice(0, 4).map((item, idx) => {
              const active = idx === activeMediaIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveMediaIdx(idx)}
                  className={`flex items-center gap-3 rounded-md p-2.5 text-right border transition-colors cursor-pointer flex-1 ${
                    active
                      ? "bg-surface-container border-accent"
                      : "bg-surface-low border-outline-variant hover:bg-surface-container/60"
                  }`}
                >
                  <span className="relative shrink-0 h-16 w-24 rounded overflow-hidden bg-surface-lowest border border-outline-variant">
                    {item.thumb ? (
                      <img
                        src={item.thumb}
                        alt={item.title}
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                    {item.kind === "video" ? (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/45">
                        <Play className="h-4 w-4 text-accent fill-accent" />
                      </span>
                    ) : null}
                  </span>
                  <span className="flex flex-col min-w-0">
                    <span className="text-[11px] font-bold text-accent">
                      {item.badge}
                    </span>
                    <span
                      dir="auto"
                      className="mt-0.5 text-xs font-bold text-on-surface line-clamp-1"
                    >
                      {item.title}
                    </span>
                  </span>
                </button>
              );
            })
          ) : (
            <div className="h-full rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col justify-center items-center text-center text-xs text-on-surface-variant">
              <Gamepad2 className="h-7 w-7 text-outline mb-2" />
              گالری تصاویر و تریلر این بازی به‌زودی تکمیل می‌شود.
            </div>
          )}
        </div>
      </section>

      {/* 3. 3-Column Meta Strip matching Stitch _3 */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-md bg-surface-low border border-outline-variant p-4 text-right">
          <p className="text-[11px] text-on-surface-variant">استودیو سازنده</p>
          <p className="mt-1.5 text-sm font-extrabold text-on-surface">
            {summary.company_name ?? "نامشخص"}
          </p>
        </div>

        <div className="rounded-md bg-surface-low border border-outline-variant p-4 text-right">
          <p className="text-[11px] text-on-surface-variant">سبک و حالت بازی</p>
          <p className="mt-1.5 text-sm font-extrabold text-accent">
            {primaryGenre} • {modesText}
          </p>
        </div>

        <div className="rounded-md bg-surface-low border border-outline-variant p-4 text-right">
          <p className="text-[11px] text-on-surface-variant">تاریخ انتشار و رده سنی</p>
          <p className="mt-1.5 text-sm font-extrabold text-on-surface">
            {formatJalaliDate(summary.release_date)} •{" "}
            <span className="text-accent">{summary.age_rating_label ?? "نامشخص"}</span>
          </p>
        </div>
      </section>

      {/* 4. 2-Column Editorial Description + Store Availability matching Stitch _3 */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-md bg-surface-low border border-outline-variant p-6">
          <h2 className="text-lg font-extrabold text-on-surface mb-3">
            معرفی کامل بازی
          </h2>
          <p className="text-sm text-on-surface-variant leading-7 whitespace-pre-line">
            {detail.description_fa ||
              summary.description ||
              "توضیحات تکمیلی برای این عنوان هنوز ثبت نشده است."}
          </p>
        </div>

        <div className="lg:col-span-5 rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
          <h2 className="text-lg font-extrabold text-on-surface">
            وضعیت موجودی و ویژگی‌های فروشگاه
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded bg-surface-container border border-outline-variant p-3 text-center">
              <span className="text-xs font-extrabold text-on-surface block">
                نسخه PS5
              </span>
              <span
                className={`mt-1 inline-block text-[11px] font-semibold ${
                  hasPs5 ? "text-accent" : "text-outline"
                }`}
              >
                {hasPs5 ? "موجود در فروشگاه" : "ناموجود"}
              </span>
            </div>

            <div className="rounded bg-surface-container border border-outline-variant p-3 text-center">
              <span className="text-xs font-extrabold text-on-surface block">
                نسخه PS4
              </span>
              <span
                className={`mt-1 inline-block text-[11px] font-semibold ${
                  hasPs4 ? "text-accent" : "text-outline"
                }`}
              >
                {hasPs4 ? "موجود در فروشگاه" : "ناموجود"}
              </span>
            </div>
          </div>

          <ul className="flex flex-col gap-2.5 text-xs text-on-surface-variant">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-accent shrink-0" />
              امکان افزودن به لیست من و تحویل حضوری به فروشنده
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-accent shrink-0" />
              نصب و راه‌اندازی تخصصی روی کنسول‌های PS4 و PS5
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-accent shrink-0" />
              بررسی آخرین موجودی و مشاوره در مراجعه حضوری
            </li>
          </ul>
        </div>
      </section>

      {/* 5. Related Games 5-column strip matching Stitch _3 */}
      {related.length > 0 ? (
        <section className="flex flex-col gap-4 pt-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold text-accent">
                پیشنهاد فروشگاه
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-on-surface">
                بازی‌های پیشنهادی مشابه
              </h2>
            </div>
            <Link
              href={`/${storeSlug}#catalog`}
              className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline"
            >
              مشاهده همه بازی‌ها
              <ArrowLeft className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {related.map((item) => (
              <GameCard key={item.id} storeSlug={storeSlug} game={item} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
