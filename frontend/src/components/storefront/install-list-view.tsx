"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  Copy,
  Gamepad2,
  HeartOff,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { MessengerIcon } from "@/components/storefront/messenger-icon";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { formatNumber, mediaUrl } from "@/lib/format";
import {
  buildMessengerUrl,
  getEnabledMessengers,
  type MessengerKey,
} from "@/lib/messengers";
import type { GameSummary, LikeState } from "@/lib/types";

interface InstallListViewProps {
  storeSlug: string;
  storeName: string;
  socialLinks?: Record<string, string>;
}

export function InstallListView({
  storeSlug,
  storeName,
  socialLinks,
}: InstallListViewProps) {
  const queryClient = useQueryClient();
  const [copied, setCopied] = useState(false);
  const [lastSent, setLastSent] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const enabledMessengers = getEnabledMessengers(socialLinks);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["store-favorites", storeSlug],
    queryFn: () =>
      apiFetch<GameSummary[]>(`/api/stores/${storeSlug}/favorites`, {
        csrf: "none",
      }),
  });

  const removeMutation = useMutation({
    mutationFn: (gameId: number) =>
      apiFetch<LikeState>(`/api/stores/${storeSlug}/games/${gameId}/like`, {
        method: "DELETE",
        csrf: "guest",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["store-favorites", storeSlug],
      });
    },
  });

  const hasAnyPs5 = items.some(
    (g) => g.has_ps5 ?? g.platforms.some((p) => p.code.toLowerCase() === "ps5"),
  );
  const hasAnyPs4 = items.some(
    (g) => g.has_ps4 ?? g.platforms.some((p) => p.code.toLowerCase() === "ps4"),
  );
  const platformSummary =
    hasAnyPs5 && hasAnyPs4 ? "PS5 / PS4" : hasAnyPs5 ? "PS5" : hasAnyPs4 ? "PS4" : "—";

  function buildListText() {
    const lines = [
      `لیست بازی‌های آماده برای نصب — ${storeName}`,
      ...items.map((g, idx) => {
        const plats: string[] = [];
        if (g.has_ps5 ?? g.platforms.some((p) => p.code.toLowerCase() === "ps5")) {
          plats.push("PS5");
        }
        if (g.has_ps4 ?? g.platforms.some((p) => p.code.toLowerCase() === "ps4")) {
          plats.push("PS4");
        }
        return `${idx + 1}. ${g.title}${plats.length ? ` (${plats.join(" / ")})` : ""}`;
      }),
    ];
    if (note.trim()) {
      lines.push(`یادداشت: ${note.trim()}`);
    }
    return lines.join("\n");
  }

  async function copyListToClipboard() {
    try {
      await navigator.clipboard.writeText(buildListText());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard unavailable in insecure context
    }
  }

  async function handleSendVia(key: MessengerKey, label: string, target: string) {
    const text = buildListText();
    await copyListToClipboard();
    setLastSent(label);
    setTimeout(() => setLastSent(null), 3000);
    const url = buildMessengerUrl(key, target, text);
    if (url) {
      window.open(url, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-outline-variant pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-4xl text-on-surface">
            لیست بازی‌های آماده برای نصب شما
          </h1>
          <p className="mt-2 text-sm text-on-surface-variant">
            بازی‌های انتخاب‌شده را بررسی کنید، در صورت نیاز موردی را حذف نمایید و لیست را به فروشنده تحویل دهید.
          </p>
        </div>
        <Link href={`/${storeSlug}`}>
          <Button variant="secondary" size="sm">
            <ArrowRight className="h-4 w-4" />
            بازگشت به کاتالوگ
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 flex flex-col gap-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-24 rounded-md bg-surface-low border border-outline-variant animate-pulse"
              />
            ))}
          </div>
          <div className="lg:col-span-4 h-64 rounded-md bg-surface-low border border-outline-variant animate-pulse" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-14 text-center">
          <div className="mx-auto mb-4 inline-flex h-14 w-14 items-center justify-center rounded-md bg-surface-container border border-outline-variant text-outline">
            <HeartOff className="h-6 w-6" />
          </div>
          <h2 className="text-base font-bold text-on-surface">
            هنوز بازی‌ای به لیست خود اضافه نکرده‌اید
          </h2>
          <p className="mt-2 text-sm text-on-surface-variant">
            از کاتالوگ فروشگاه، بازی‌های دلخواه PS4 و PS5 را انتخاب کنید تا در این لیست ذخیره شوند.
          </p>
          <Link href={`/${storeSlug}`} className="inline-block mt-5">
            <Button>مشاهده کاتالوگ بازی‌ها</Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Right: Selected Games */}
          <div className="lg:col-span-8 flex flex-col gap-3">
            {items.map((game) => {
              const cover = mediaUrl(game.ps5_cover_path ?? game.ps4_cover_path);
              const hasPs5 =
                game.has_ps5 ??
                game.platforms.some((p) => p.code.toLowerCase() === "ps5");
              const hasPs4 =
                game.has_ps4 ??
                game.platforms.some((p) => p.code.toLowerCase() === "ps4");

              return (
                <div
                  key={game.id}
                  className="flex items-center gap-4 rounded-md bg-surface-low border border-outline-variant p-3.5 sm:p-4"
                >
                  <Link
                    href={`/${storeSlug}/games/${game.slug}`}
                    className="shrink-0 h-20 w-16 rounded overflow-hidden bg-surface-lowest border border-outline-variant"
                  >
                    {cover ? (
                      <img
                        src={cover}
                        alt={game.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-outline">
                        <Gamepad2 className="h-5 w-5" />
                      </div>
                    )}
                  </Link>

                  <div className="flex-1 min-w-0">
                    <Link
                      href={`/${storeSlug}/games/${game.slug}`}
                      className="text-sm sm:text-base font-bold text-on-surface hover:text-accent transition-colors line-clamp-1"
                    >
                      {game.title}
                    </Link>
                    {game.company_name ? (
                      <p className="text-xs text-accent mt-0.5 truncate">
                        {game.company_name}
                      </p>
                    ) : null}
                    <div className="mt-2 flex items-center gap-1.5">
                      {hasPs5 ? (
                        <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-[#101014]">
                          PS5
                        </span>
                      ) : null}
                      {hasPs4 ? (
                        <span className="rounded bg-[#0068cc] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                          PS4
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link href={`/${storeSlug}/games/${game.slug}`} className="hidden sm:block">
                      <Button variant="secondary" size="sm">
                        جزئیات
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      loading={
                        removeMutation.isPending && removeMutation.variables === game.id
                      }
                      onClick={() => removeMutation.mutate(game.id)}
                      className="text-error hover:bg-error-container/40 border border-outline-variant"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      حذف
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Left: Summary Sidebar Card matching Stitch _6 */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24 rounded-md bg-surface-low border border-outline-variant p-5 sm:p-6 flex flex-col gap-5">
            <h2 className="text-lg font-extrabold text-on-surface">
              تحویل لیست به فروشنده
            </h2>

            <dl className="divide-y divide-outline-variant text-sm">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-xs text-on-surface-variant">تعداد بازی‌های انتخابی</dt>
                <dd className="font-extrabold text-on-surface">
                  {formatNumber(items.length)} عنوان
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-xs text-on-surface-variant">پلتفرم‌های انتخابی</dt>
                <dd dir="ltr" className="font-extrabold text-accent">
                  {platformSummary}
                </dd>
              </div>
            </dl>

            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="install-note"
                className="text-xs font-semibold text-on-surface-variant"
              >
                مدل دستگاه یا یادداشت برای فروشنده (اختیاری)
              </label>
              <input
                id="install-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="مثلاً: PS5 اسلیم ۱ ترابایت"
                className="h-10 w-full rounded bg-surface-lowest px-3 text-xs text-on-surface placeholder:text-outline border border-outline-variant focus:outline-none focus:border-accent"
              />
            </div>

            <Button size="lg" onClick={copyListToClipboard} className="w-full">
              {copied ? (
                <>
                  <Check className="h-4 w-4" />
                  لیست کپی شد!
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  کپی لیست بازی‌ها
                </>
              )}
            </Button>

            {enabledMessengers.length > 0 ? (
              <div className="border-t border-outline-variant pt-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                  <span className="font-semibold">ارسال مستقیم به {storeName}</span>
                  {lastSent ? (
                    <span className="text-accent font-bold">
                      کپی و باز شد ({lastSent})
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-2">
                  {enabledMessengers.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      title={
                        m.supportsPrefill
                          ? `کپی و ارسال در ${m.label}`
                          : `کپی لیست و باز کردن ${m.label} (Paste کنید)`
                      }
                      onClick={() => handleSendVia(m.key, m.label, m.value)}
                      className="flex-1 min-w-0 group flex flex-col items-center justify-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container py-2.5 px-1.5 hover:bg-surface-highest hover:-translate-y-0.5 transition-all cursor-pointer"
                    >
                      <span
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm transition-transform group-hover:scale-105"
                        style={{ backgroundColor: m.badgeColor }}
                      >
                        <MessengerIcon messenger={m.key} className="h-4 w-4" />
                      </span>
                      <span className="text-[11px] font-bold text-on-surface-variant group-hover:text-on-surface whitespace-nowrap">
                        {m.label}
                      </span>
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-outline text-center">
                  با لمس هر پیام‌رسان، لیست خودکار کپی می‌شود.
                </p>
              </div>
            ) : (
              <p className="border-t border-outline-variant pt-3 text-[11px] text-on-surface-variant leading-relaxed">
                این فروشگاه هنوز پیام‌رسانی فعال نکرده است؛ لیست کپی‌شده را هنگام مراجعه حضوری نشان دهید.
              </p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
