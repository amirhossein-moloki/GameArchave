"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Gamepad2, Heart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { apiFetch } from "@/lib/api";
import { mediaUrl } from "@/lib/format";
import type { GameSummary, LikeState } from "@/lib/types";

interface GameCardProps {
  storeSlug: string;
  game: GameSummary;
}

export function GameCard({ storeSlug, game }: GameCardProps) {
  const queryClient = useQueryClient();
  const [liked, setLiked] = useState(game.is_liked);
  const cover = mediaUrl(game.ps5_cover_path ?? game.ps4_cover_path);

  const hasPs5 =
    game.has_ps5 ?? game.platforms.some((p) => p.code.toLowerCase() === "ps5");
  const hasPs4 =
    game.has_ps4 ?? game.platforms.some((p) => p.code.toLowerCase() === "ps4");
  const platformLabel =
    hasPs5 && hasPs4 ? "PS5 / PS4" : hasPs5 ? "PS5" : hasPs4 ? "PS4" : "";

  const toggleMutation = useMutation({
    mutationFn: (nextLiked: boolean) =>
      apiFetch<LikeState>(`/api/stores/${storeSlug}/games/${game.id}/like`, {
        method: nextLiked ? "POST" : "DELETE",
        csrf: "guest",
      }),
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

  return (
    <article className="group relative flex flex-col rounded-md overflow-hidden bg-surface-low border border-outline-variant hover:border-outline transition-colors duration-100 aspect-[2/3]">
      {/* Full-bleed poster image */}
      <Link
        href={`/${storeSlug}/games/${game.slug}`}
        className="absolute inset-0 block"
        aria-label={game.title}
      >
        {cover ? (
          <img
            src={cover}
            alt={game.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-outline bg-gradient-to-br from-surface-container to-surface-lowest">
            <Gamepad2 className="h-9 w-9 opacity-45" />
            <span className="text-[11px]">بدون تصویر کاور</span>
          </div>
        )}
      </Link>

      {/* Dark scrim for crisp editorial text contrast */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b0b0e] via-[#0b0b0e]/75 via-40% to-transparent"
      />

      {/* Platform pill (top-right matching Stitch _2) */}
      {platformLabel ? (
        <span
          dir="ltr"
          className="pointer-events-none absolute top-2.5 right-2.5 rounded bg-[#0b0b0e]/85 border border-white/15 px-2 py-0.5 text-[10px] font-bold text-white tracking-wide"
        >
          {platformLabel}
        </span>
      ) : null}

      {/* Bottom content overlay */}
      <div className="relative z-10 mt-auto p-3 flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          {game.company_name && game.company_slug ? (
            <Link
              href={`/${storeSlug}/companies/${game.company_slug}`}
              className="font-semibold text-accent hover:underline truncate"
            >
              {game.company_name}
            </Link>
          ) : (
            <span className="font-semibold text-accent truncate">
              {platformLabel || "پلی‌استیشن"}
            </span>
          )}
          <span className="text-on-surface-variant shrink-0">
            {game.release_date ? game.release_date.slice(0, 4) : ""}
          </span>
        </div>

        <Link
          href={`/${storeSlug}/games/${game.slug}`}
          className="text-sm font-extrabold text-white line-clamp-1 hover:text-accent transition-colors"
        >
          {game.title}
        </Link>

        <div className="mt-1 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
          <span className="text-[11px] text-on-surface-variant truncate">
            {game.age_rating_label ?? "تک‌نفره"}
          </span>

          <button
            type="button"
            onClick={() => toggleMutation.mutate(!liked)}
            disabled={toggleMutation.isPending}
            className={`inline-flex items-center gap-1 h-7 px-2.5 rounded text-[11px] font-bold transition-colors duration-100 cursor-pointer shrink-0 border ${
              liked
                ? "bg-accent text-on-primary border-accent"
                : "bg-surface-container/90 text-on-surface border-white/15 hover:bg-surface-high hover:border-accent/50"
            }`}
          >
            <Heart
              className={`h-3 w-3 ${liked ? "fill-on-primary" : ""}`}
              strokeWidth={2.2}
            />
            <span>{liked ? "در لیست" : "پسندیدم"}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
