"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Gamepad2, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { apiFetch, translateApiError } from "@/lib/api";
import { formatNumber, mediaUrl } from "@/lib/format";
import type { StoreGameItem } from "@/lib/types";

type StatusFilter = "all" | "active" | "inactive";

export default function StoreAdminGamesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: items = [], isLoading } = useQuery({
    queryKey: ["store-owner-games"],
    queryFn: () => apiFetch<StoreGameItem[]>("/api/store/games", { csrf: "none" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      gameId,
      is_available,
      has_ps4,
      has_ps5,
    }: {
      gameId: number;
      is_available: boolean;
      has_ps4: boolean;
      has_ps5: boolean;
    }) =>
      apiFetch<StoreGameItem>(`/api/store/games/${gameId}`, {
        method: "PUT",
        body: { is_available, has_ps4, has_ps5 },
        csrf: "admin",
      }),
    onSuccess: (updated) => {
      setErrorMsg(null);
      queryClient.setQueryData<StoreGameItem[]>(["store-owner-games"], (old) =>
        (old ?? []).map((item) => (item.game_id === updated.game_id ? updated : item)),
      );
      void queryClient.invalidateQueries({ queryKey: ["store-dashboard"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === "active" && !item.is_available) return false;
      if (filter === "inactive" && item.is_available) return false;
      if (!q) return true;
      return (
        item.title_fa.toLowerCase().includes(q) ||
        item.title_en.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q)
      );
    });
  }, [items, search, filter]);

  const activeCount = items.filter((i) => i.is_available).length;

  function toggleAvailability(item: StoreGameItem) {
    const nextAvailable = !item.is_available;
    let nextPs4 = item.has_ps4;
    let nextPs5 = item.has_ps5;
    if (nextAvailable && !nextPs4 && !nextPs5) {
      nextPs5 = item.master_has_ps5;
      nextPs4 = !nextPs5 && item.master_has_ps4;
    }
    updateMutation.mutate({
      gameId: item.game_id,
      is_available: nextAvailable,
      has_ps4: nextAvailable ? nextPs4 : false,
      has_ps5: nextAvailable ? nextPs5 : false,
    });
  }

  function togglePlatform(item: StoreGameItem, platform: "ps4" | "ps5") {
    const nextPs4 = platform === "ps4" ? !item.has_ps4 : item.has_ps4;
    const nextPs5 = platform === "ps5" ? !item.has_ps5 : item.has_ps5;
    const nextAvailable = nextPs4 || nextPs5;
    updateMutation.mutate({
      gameId: item.game_id,
      is_available: nextAvailable,
      has_ps4: nextPs4,
      has_ps5: nextPs5,
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
            تنها با یک کلیک، موجودی بازی‌ها را به‌روز کنید
          </h1>
          <p className="mt-1.5 text-sm text-on-surface-variant">
            بازی‌های موردنظر را از آرشیو آماده پلتفرم در ویترین خود فعال یا غیرفعال کنید و نسخه PS4 یا PS5 را مشخص نمایید.
          </p>
        </div>

        <span className="shrink-0 rounded bg-surface-container border border-accent/40 px-3 py-1.5 text-xs font-bold text-accent">
          {formatNumber(activeCount)} بازی فعال در ویترین
        </span>
      </div>

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3.5 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      {/* Search & Filter Bar matching Stitch _12 */}
      <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-outline" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی نام بازی در آرشیو پلتفرم..."
            className="h-10 w-full rounded bg-surface-low pr-10 pl-3 text-xs text-on-surface placeholder:text-outline border border-outline-variant focus:outline-none focus:border-accent"
          />
        </div>

        <div className="flex items-center gap-2">
          {(
            [
              ["all", "همه"],
              ["active", "فقط فعال‌ها"],
              ["inactive", "غیرفعال"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`h-10 px-3.5 rounded text-xs font-bold border transition-colors cursor-pointer ${
                filter === key
                  ? "bg-accent text-on-primary border-accent"
                  : "bg-surface-low text-on-surface-variant border-outline-variant hover:text-on-surface"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Games Table matching Stitch _12 */}
      <div className="rounded-md bg-surface-low border border-outline-variant overflow-x-auto">
        <table className="w-full text-right text-sm min-w-[640px]">
          <thead className="border-b border-outline-variant bg-surface-container/60 text-xs text-on-surface-variant">
            <tr>
              <th className="py-3.5 px-4 font-semibold">نام بازی</th>
              <th className="py-3.5 px-4 font-semibold">ژانر و سال</th>
              <th className="py-3.5 px-4 font-semibold">نسخه‌های موجود در فروشگاه</th>
              <th className="py-3.5 px-4 font-semibold text-left">نمایش در ویترین</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {isLoading ? (
              <tr>
                <td colSpan={4} className="py-10 text-center text-xs text-outline">
                  در حال بارگذاری بازی‌ها...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-10 text-center text-xs text-outline">
                  بازی‌ای مطابق فیلتر پیدا نشد.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const cover = mediaUrl(item.ps5_cover_path ?? item.ps4_cover_path);
                const busy =
                  updateMutation.isPending &&
                  updateMutation.variables?.gameId === item.game_id;
                return (
                  <tr
                    key={item.game_id}
                    className="hover:bg-surface-container/40 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="shrink-0 h-12 w-10 rounded overflow-hidden bg-surface-lowest border border-outline-variant">
                          {cover ? (
                            <img
                              src={cover}
                              alt={item.title_fa}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-outline">
                              <Gamepad2 className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-on-surface truncate">
                            {item.title_fa}
                          </p>
                          <p dir="ltr" className="text-[11px] text-outline truncate text-right">
                            {item.title_en}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-xs text-on-surface-variant">
                      {item.categories.length > 0
                        ? `${item.categories.slice(0, 2).join("، ")} • `
                        : ""}
                      {item.release_date ? item.release_date.slice(0, 4) : "—"}
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!item.master_has_ps5 || busy}
                          onClick={() => togglePlatform(item, "ps5")}
                          className={`h-8 px-3 rounded text-xs font-extrabold border transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                            item.has_ps5
                              ? "bg-accent text-on-primary border-accent"
                              : "bg-surface-container text-on-surface-variant border-outline-variant hover:border-outline"
                          }`}
                        >
                          PS5
                        </button>
                        <button
                          type="button"
                          disabled={!item.master_has_ps4 || busy}
                          onClick={() => togglePlatform(item, "ps4")}
                          className={`h-8 px-3 rounded text-xs font-extrabold border transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed ${
                            item.has_ps4
                              ? "bg-accent text-on-primary border-accent"
                              : "bg-surface-container text-on-surface-variant border-outline-variant hover:border-outline"
                          }`}
                        >
                          PS4
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-left">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => toggleAvailability(item)}
                        className={`h-8 px-3.5 rounded text-xs font-bold border transition-colors cursor-pointer disabled:opacity-50 ${
                          item.is_available
                            ? "bg-accent text-on-primary border-accent"
                            : "bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface"
                        }`}
                      >
                        {item.is_available ? "فعال در ویترین" : "غیرفعال"}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
