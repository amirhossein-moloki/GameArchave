"use client";

import { ChevronLeft, ChevronRight, Clock, Flame, Newspaper } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { blogMediaUrl, formatReadingTime } from "@/lib/blog-api";
import type { BlogArticle } from "@/lib/blog-types";
import { formatJalaliDate } from "@/lib/format";

interface BlogHeroSliderProps {
  articles: BlogArticle[];
}

export function BlogHeroSlider({ articles }: BlogHeroSliderProps) {
  const slides = articles.slice(0, 5);
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const id = setInterval(() => {
      setActive((prev) => (prev + 1) % slides.length);
    }, 6000);
    return () => clearInterval(id);
  }, [slides.length, paused]);

  if (slides.length === 0) return null;
  const current = slides[active] ?? slides[0];
  const cover = blogMediaUrl(current.cover_image);

  return (
    <section
      className="relative rounded-md overflow-hidden border border-outline-variant bg-surface-low min-h-[340px] sm:min-h-[430px] flex items-end"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="مقالات ویژه"
    >
      {cover ? (
        <img
          src={cover}
          alt={current.cover_image?.alt_text || current.title}
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        />
      ) : (
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-l from-primary-container/35 via-surface-container to-surface-lowest flex items-center justify-start pl-16"
        >
          <Newspaper className="h-36 w-36 text-accent/10" />
        </div>
      )}

      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-t from-[#0b0b0e] via-[#0b0b0e]/55 to-transparent"
      />
      <div
        aria-hidden
        className="absolute inset-0 bg-gradient-to-l from-[#0b0b0e]/90 via-[#0b0b0e]/35 to-transparent"
      />

      <div className="relative z-10 w-full p-6 sm:p-10 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
        <div className="max-w-2xl flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {current.category ? (
              <span className="rounded bg-accent px-2.5 py-0.5 text-[11px] font-extrabold text-on-primary">
                {current.category}
              </span>
            ) : null}
            {current.is_hot ? (
              <span className="inline-flex items-center gap-1 rounded bg-error-container/90 border border-error/40 px-2 py-0.5 text-[11px] font-bold text-on-error-container">
                <Flame className="h-3 w-3" />
                مقاله داغ
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1 text-[11px] text-white/80">
              <Clock className="h-3 w-3 text-accent" />
              {formatReadingTime(current.reading_time_sec)}
            </span>
            {current.published_at_iso ? (
              <span className="text-[11px] text-white/70">
                {formatJalaliDate(current.published_at_iso)}
              </span>
            ) : null}
          </div>

          <Link href={`/mag/${encodeURIComponent(current.slug)}`}>
            <h1 className="font-display text-2xl sm:text-4xl lg:text-[42px] text-white leading-[1.2] hover:text-accent transition-colors">
              {current.title}
            </h1>
          </Link>

          {current.excerpt || current.short_description ? (
            <p className="text-sm text-white/80 line-clamp-2 leading-relaxed max-w-xl">
              {current.excerpt || current.short_description}
            </p>
          ) : null}

          <div className="pt-1">
            <Link
              href={`/mag/${encodeURIComponent(current.slug)}`}
              className="inline-flex items-center gap-2 h-10 px-5 rounded bg-primary-container text-xs font-extrabold text-white hover:opacity-90 transition-opacity"
            >
              مطالعه مقاله
              <ChevronLeft className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {slides.length > 1 ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="اسلاید قبلی"
              onClick={() => setActive((p) => (p - 1 + slides.length) % slides.length)}
              className="h-9 w-9 rounded bg-surface-container/80 backdrop-blur border border-white/15 flex items-center justify-center text-white hover:border-accent cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-1.5 px-1">
              {slides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`اسلاید ${idx + 1}`}
                  onClick={() => setActive(idx)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    idx === active ? "w-6 bg-accent" : "w-2 bg-white/35 hover:bg-white/60"
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              aria-label="اسلاید بعدی"
              onClick={() => setActive((p) => (p + 1) % slides.length)}
              className="h-9 w-9 rounded bg-surface-container/80 backdrop-blur border border-white/15 flex items-center justify-center text-white hover:border-accent cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
