"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Gamepad2, Pencil, Plus, Search, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { usePanelSession } from "@/components/panel/panel-shell";
import { Button } from "@/components/ui/button";
import { apiFetch, translateApiError } from "@/lib/api";
import { formatNumber, mediaUrl } from "@/lib/format";
import type { PaginatedGamesResponse } from "@/lib/types";

const STATUS_LABELS: Record<string, string> = {
  published: "منتشرشده",
  draft: "پیش‌نویس",
  archived: "آرشیو",
};

export default function AdminGamesPage() {
  const session = usePanelSession();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const qs = new URLSearchParams();
  if (search.trim()) qs.set("q", search.trim());
  if (statusFilter) qs.set("status", statusFilter);

  const { data, isLoading } = useQuery({
    queryKey: ["admin-games", qs.toString()],
    queryFn: () =>
      apiFetch<PaginatedGamesResponse>(
        `/api/admin/games${qs.toString() ? `?${qs.toString()}` : ""}`,
        { csrf: "none" },
      ),
  });

  const featuredMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/admin/games/${id}/featured`, {
        method: "POST",
        csrf: "admin",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-games"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      apiFetch(`/api/admin/games/${id}/status`, {
        method: "POST",
        body: { status },
        csrf: "admin",
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-games"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/api/admin/games/${id}`, { method: "DELETE", csrf: "admin" }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-games"] });
    },
    onError: (err) => setErrorMsg(translateApiError(err)),
  });

  const games = data?.items ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
            مدیریت آرشیو مرجع بازی‌ها
          </h1>
          <p className="mt-1.5 text-sm text-on-surface-variant">
            {formatNumber(data?.total_count ?? 0)} عنوان در آرشیو مرکزی گیم‌لند
          </p>
        </div>

        <Link href="/admin/games/new">
          <Button>
            <Plus className="h-4 w-4" />
            افزودن بازی جدید
          </Button>
        </Link>
      </div>

      {errorMsg ? (
        <div className="flex items-start gap-2 rounded bg-error-container/60 border border-error/40 px-3.5 py-2.5 text-xs text-on-error-container">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-error" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-outline" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="جستجوی نام بازی..."
            className="h-10 w-full rounded bg-surface-low pr-10 pl-3 text-xs text-on-surface placeholder:text-outline border border-outline-variant focus:outline-none focus:border-accent"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-10 rounded bg-surface-low px-3 text-xs font-semibold text-on-surface border border-outline-variant focus:outline-none focus:border-accent"
        >
          <option value="">همه وضعیت‌ها</option>
          <option value="published">منتشرشده</option>
          <option value="draft">پیش‌نویس</option>
          <option value="archived">آرشیو</option>
        </select>
      </div>

      <div className="rounded-md bg-surface-low border border-outline-variant overflow-x-auto">
        <table className="w-full text-right text-sm min-w-[700px]">
          <thead className="border-b border-outline-variant bg-surface-container/60 text-xs text-on-surface-variant">
            <tr>
              <th className="py-3 px-4 font-semibold">بازی</th>
              <th className="py-3 px-4 font-semibold">پلتفرم</th>
              <th className="py-3 px-4 font-semibold">وضعیت</th>
              <th className="py-3 px-4 font-semibold">ویژه</th>
              <th className="py-3 px-4 font-semibold text-left">عملیات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-outline-variant">
            {isLoading ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-xs text-outline">
                  در حال بارگذاری...
                </td>
              </tr>
            ) : games.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 text-center text-xs text-outline">
                  بازی‌ای یافت نشد.
                </td>
              </tr>
            ) : (
              games.map((game) => {
                const cover = mediaUrl(game.ps5_cover_path ?? game.ps4_cover_path);
                return (
                  <tr key={game.id} className="hover:bg-surface-container/35">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <div className="shrink-0 h-12 w-10 rounded overflow-hidden bg-surface-lowest border border-outline-variant">
                          {cover ? (
                            <img src={cover} alt={game.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-outline">
                              <Gamepad2 className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-on-surface truncate">
                            {game.title}
                          </p>
                          <p dir="ltr" className="text-[11px] text-outline truncate text-right">
                            {game.slug}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="flex gap-1">
                        {game.platforms.map((p) => (
                          <span
                            key={p.id}
                            className="rounded bg-surface-container border border-outline-variant px-1.5 py-0.5 text-[10px] font-bold text-accent"
                          >
                            {p.code.toUpperCase()}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <select
                        value={game.status}
                        onChange={(e) =>
                          statusMutation.mutate({ id: game.id, status: e.target.value })
                        }
                        className="h-8 rounded bg-surface-container px-2 text-xs font-semibold text-on-surface border border-outline-variant"
                      >
                        {Object.entries(STATUS_LABELS).map(([k, label]) => (
                          <option key={k} value={k}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => featuredMutation.mutate(game.id)}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded border cursor-pointer ${
                          game.is_featured
                            ? "bg-accent text-on-primary border-accent"
                            : "bg-surface-container text-outline border-outline-variant hover:text-on-surface"
                        }`}
                        title="ویژه در ویترین"
                      >
                        <Star className={`h-4 w-4 ${game.is_featured ? "fill-on-primary" : ""}`} />
                      </button>
                    </td>

                    <td className="py-3 px-4 text-left">
                      <div className="inline-flex items-center gap-2">
                        <Link href={`/admin/games/${game.id}`}>
                          <Button variant="secondary" size="sm">
                            <Pencil className="h-3.5 w-3.5" />
                            ویرایش
                          </Button>
                        </Link>
                        {session?.is_super_admin ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (window.confirm(`حذف بازی «${game.title}»؟`)) {
                                deleteMutation.mutate(game.id);
                              }
                            }}
                            className="text-error border border-outline-variant hover:bg-error-container/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        ) : null}
                      </div>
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
