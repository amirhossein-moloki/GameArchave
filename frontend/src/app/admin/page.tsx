"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Archive,
  CheckCircle2,
  FileText,
  Gamepad2,
  Heart,
  Layers,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { formatNumber, mediaUrl } from "@/lib/format";
import type { AdminDashboardResponse } from "@/lib/types";

export default function AdminDashboardPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["admin-dashboard"],
    queryFn: () =>
      apiFetch<AdminDashboardResponse>("/api/admin/dashboard", { csrf: "none" }),
  });

  if (isLoading || !data) {
    return (
      <div className="flex flex-col gap-4">
        <div className="h-16 rounded-md bg-surface-low animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-md bg-surface-low animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const { stats } = data;
  const kpis = [
    { label: "کل بازی‌های آرشیو", value: stats.total_games, icon: Gamepad2, accent: true },
    { label: "بازی‌های منتشرشده", value: stats.published_games, icon: CheckCircle2 },
    { label: "پیش‌نویس‌ها", value: stats.draft_games, icon: FileText },
    { label: "آرشیوشده", value: stats.archived_games, icon: Archive },
    { label: "کل انتخاب در لیست‌ها", value: stats.total_likes, icon: Heart, accent: true },
    { label: "دسته‌بندی‌های فعال", value: stats.active_categories, icon: Layers },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl text-on-surface">
            کنترل مرکزی پلتفرم گیم‌لند
          </h1>
          <p className="mt-1.5 text-sm text-on-surface-variant">
            وضعیت لحظه‌ای آرشیو مرجع بازی‌ها، محبوب‌ترین عناوین و میانبرهای مدیریتی.
          </p>
        </div>

        <Link href="/admin/games/new">
          <Button>
            <Plus className="h-4 w-4" />
            افزودن بازی جدید
          </Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map(({ label, value, icon: Icon, accent }) => (
          <div
            key={label}
            className="rounded-md bg-surface-low border border-outline-variant p-5"
          >
            <div className="flex items-center justify-between text-xs text-on-surface-variant">
              <span>{label}</span>
              <Icon className={`h-4 w-4 ${accent ? "text-accent" : "text-outline"}`} />
            </div>
            <p
              className={`mt-3 text-3xl font-extrabold ${
                accent ? "text-accent" : "text-on-surface"
              }`}
            >
              {formatNumber(value)}
            </p>
          </div>
        ))}
      </div>

      {/* Top Liked */}
      <section className="rounded-md bg-surface-low border border-outline-variant p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-on-surface">
            محبوب‌ترین بازی‌ها در لیست مشتریان
          </h2>
          <Link href="/admin/games" className="text-xs font-bold text-accent hover:underline">
            مشاهده همه بازی‌ها
          </Link>
        </div>

        {stats.top_liked.length === 0 ? (
          <p className="text-xs text-outline">هنوز آماری ثبت نشده است.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {stats.top_liked.map((game) => {
              const cover = mediaUrl(game.ps5_cover_path ?? game.ps4_cover_path);
              return (
                <Link
                  key={game.id}
                  href={`/admin/games/${game.id}`}
                  className="flex items-center gap-3 rounded bg-surface-container border border-outline-variant p-3 hover:border-accent/60 transition-colors"
                >
                  <div className="shrink-0 h-14 w-11 rounded overflow-hidden bg-surface-lowest border border-outline-variant">
                    {cover ? (
                      <img src={cover} alt={game.title} className="w-full h-full object-cover" />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-on-surface truncate">
                      {game.title}
                    </p>
                    <p className="mt-1 text-[11px] font-semibold text-accent">
                      {formatNumber(game.like_count)} انتخاب
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
