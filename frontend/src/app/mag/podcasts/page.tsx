import { Headphones } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  blogMediaUrl,
  fetchPodcastCategories,
  fetchPodcasts,
} from "@/lib/blog-api";
import { formatNumber } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "پادکست‌های گیم‌رک",
  description: "پادکست‌های صوتی و تصویری بررسی بازی‌ها و اخبار PlayStation.",
};

export default async function MagPodcastsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const sp = await searchParams;
  const activeCat = sp.category;

  const [categories, podcasts] = await Promise.all([
    fetchPodcastCategories(),
    fetchPodcasts(activeCat),
  ]);

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-col gap-2 border-b border-outline-variant pb-5">
        <h1 className="font-display text-3xl sm:text-4xl text-on-surface flex items-center gap-2.5">
          <Headphones className="h-7 w-7 text-accent" />
          پادکست‌های گیم‌رک
        </h1>
        <p className="text-sm text-on-surface-variant">
          گفت‌وگو، نقد و بررسی و آخرین خبرهای صنعت گیم به زبان فارسی.
        </p>
      </div>

      {categories.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <Link
            href="/mag/podcasts"
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold ${
              !activeCat
                ? "bg-primary-container text-white"
                : "bg-surface-low border border-outline-variant text-on-surface-variant hover:border-accent"
            }`}
          >
            همه
          </Link>
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/mag/podcasts?category=${cat.id}`}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
                String(cat.id) === activeCat
                  ? "bg-primary-container text-white"
                  : "bg-surface-low border border-outline-variant text-on-surface-variant hover:border-accent"
              }`}
            >
              {cat.title}
            </Link>
          ))}
        </div>
      ) : null}

      {podcasts.length === 0 ? (
        <div className="rounded-md bg-surface-low border border-outline-variant p-10 text-center text-sm text-on-surface-variant">
          هنوز اپیزودی منتشر نشده است.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {podcasts.map((pod) => {
            const cover = blogMediaUrl(pod.cover_image);
            const audio = blogMediaUrl(pod.audio_file);
            const video = blogMediaUrl(pod.video_file) ?? pod.video_url;
            return (
              <article
                key={pod.id}
                className="rounded-md bg-surface-low border border-outline-variant p-5 flex flex-col gap-4"
              >
                <div className="flex items-start gap-4">
                  <div className="h-20 w-20 rounded-md overflow-hidden bg-surface-lowest border border-outline-variant shrink-0 flex items-center justify-center text-accent">
                    {cover ? (
                      <img
                        src={cover}
                        alt={pod.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Headphones className="h-7 w-7 opacity-60" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col gap-1">
                    {pod.episode_number ? (
                      <span className="text-[11px] font-bold text-accent">
                        اپیزود {formatNumber(pod.episode_number)}
                      </span>
                    ) : null}
                    <h2 className="text-base font-extrabold text-on-surface line-clamp-2">
                      {pod.title}
                    </h2>
                    {pod.published_date_jalali ? (
                      <span className="text-[11px] text-outline">
                        {pod.published_date_jalali}
                      </span>
                    ) : null}
                  </div>
                </div>

                {pod.description ? (
                  <p className="text-xs text-on-surface-variant leading-relaxed line-clamp-3">
                    {pod.description.replace(/<[^>]+>/g, "")}
                  </p>
                ) : null}

                {audio ? (
                  <audio controls preload="none" className="w-full h-9">
                    <source src={audio} />
                  </audio>
                ) : video && video.startsWith("http") ? (
                  <a
                    href={video}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center h-9 rounded bg-surface-container border border-outline-variant text-xs font-bold text-accent hover:border-accent"
                  >
                    مشاهده نسخه ویدیویی
                  </a>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
