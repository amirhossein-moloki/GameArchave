"use client";

import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Newspaper,
  Star,
  User,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { blogMediaUrl, formatReadingTime } from "@/lib/blog-api";
import type { BlogArticle } from "@/lib/blog-types";
import { formatJalaliDate, formatNumber } from "@/lib/format";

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
    }, 6500);
    return () => clearInterval(id);
  }, [slides.length, paused]);

  if (slides.length === 0) return null;
  const total = slides.length;
  const prevIdx = (active - 1 + total) % total;
  const nextIdx = (active + 1) % total;
  const current = slides[active];
  const prevSlide = total > 1 ? slides[prevIdx] : null;
  const nextSlide = total > 1 ? slides[nextIdx] : null;

  const renderSlideCard = (article: BlogArticle, isCenter: boolean) => {
    const cover = blogMediaUrl(article.cover_image);
    return (
      <Link
        href={`/mag/${encodeURIComponent(article.slug)}`}
        className={`group relative overflow-hidden rounded-xl border bg-surface-low min-h-[300px] sm:min-h-[330px] flex flex-col justify-between transition-all duration-300 ${
          isCenter
            ? "border-outline-variant hover:border-accent/60 opacity-100"
            : "border-outline-variant/60 opacity-45 hover:opacity-70"
        }`}
      >
        {cover ? (
          <img
            src={cover}
            alt={article.cover_image?.alt_text || article.title}
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-l from-primary-container/30 via-surface-container to-surface-lowest flex items-center justify-start pl-12"
          >
            <Newspaper className="h-28 w-28 text-accent/15" />
          </div>
        )}

        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-[#0b0b0e] via-[#0b0b0e]/65 to-[#0b0b0e]/20"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-l from-[#0b0b0e]/90 via-[#0b0b0e]/40 to-transparent"
        />

        {/* Top floating views pill */}
        <div className="relative z-10 flex items-center justify-end p-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0b0b0e]/75 backdrop-blur-md border border-white/10 px-3 py-1 text-[11px] font-bold text-white">
            <Star className="h-3 w-3 text-accent fill-accent" />
            {formatNumber(article.views_count ?? 0)} بازدید
          </span>
        </div>

        {/* Bottom content */}
        <div className="relative z-10 p-5 sm:p-7 flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {article.is_hot ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-extrabold text-on-primary">
                <Star className="h-3 w-3 fill-current" />
                مقاله داغ
              </span>
            ) : null}
            {article.category ? (
              <span className="rounded-full bg-surface-container/90 border border-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-on-surface">
                {article.category}
              </span>
            ) : null}
          </div>

          <h3
            className={`font-extrabold text-white leading-snug line-clamp-2 group-hover:text-accent transition-colors ${
              isCenter ? "text-lg sm:text-2xl" : "text-base"
            }`}
          >
            {article.title}
          </h3>

          {article.excerpt || article.short_description ? (
            <p className="text-xs sm:text-[13px] text-on-surface-variant line-clamp-2 leading-relaxed max-w-2xl">
              {article.excerpt || article.short_description}
            </p>
          ) : null}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-[11px] text-on-surface-variant">
            <div className="flex flex-wrap items-center gap-3.5">
              <span className="inline-flex items-center gap-1">
                <User className="h-3.5 w-3.5 text-outline" />
                {article.author?.display_name ?? "تحریریه گیم‌رک"}
              </span>
              {article.published_at_iso ? (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-outline" />
                  {formatJalaliDate(article.published_at_iso)}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-outline" />
                {formatReadingTime(article.reading_time_sec)}
              </span>
            </div>

            <span className="inline-flex items-center gap-1 font-extrabold text-accent group-hover:translate-x-[-2px] transition-transform">
              مطالعه مقاله
              <ChevronLeft className="h-3.5 w-3.5" />
            </span>
          </div>
        </div>
      </Link>
    );
  };

  return (
    <section
      className="flex flex-col gap-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-label="داغ‌ترین مطالب مجله"
    >
      {/* Section Header Row (matching Sayra exact layout) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="h-9 w-9 rounded-lg bg-accent/15 border border-accent/35 flex items-center justify-center text-accent shrink-0">
            <Star className="h-4.5 w-4.5 fill-accent" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-on-surface">
                داغ‌ترین مطالب مجله
              </h2>
              <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] font-extrabold text-on-primary">
                ویژه
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-on-surface-variant">
              منتخب مقاله‌های داغ و پرمخاطب گیم‌رک
            </p>
          </div>
        </div>

        {total > 1 ? (
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="rounded-full bg-surface-low border border-outline-variant px-3 py-1 text-[11px] font-semibold text-on-surface-variant">
              {formatNumber(active + 1)} از {formatNumber(total)}
            </span>
            <button
              type="button"
              aria-label="اسلاید قبلی"
              onClick={() => setActive(prevIdx)}
              className="h-10 w-10 rounded-full bg-surface-low border border-outline-variant flex items-center justify-center text-on-surface hover:border-accent hover:text-accent transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="اسلاید بعدی"
              onClick={() => setActive(nextIdx)}
              className="h-10 w-10 rounded-full bg-surface-low border border-outline-variant flex items-center justify-center text-on-surface hover:border-accent hover:text-accent transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          </div>
        ) : null}
      </div>

      {/* Peek Carousel */}
      {total > 1 && prevSlide && nextSlide ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="hidden lg:block lg:col-span-2 overflow-hidden">
            {renderSlideCard(prevSlide, false)}
          </div>
          <div className="lg:col-span-8">{renderSlideCard(current, true)}</div>
          <div className="hidden lg:block lg:col-span-2 overflow-hidden">
            {renderSlideCard(nextSlide, false)}
          </div>
        </div>
      ) : (
        renderSlideCard(current, true)
      )}

      {/* Centered Pagination Dots */}
      {total > 1 ? (
        <div className="flex items-center justify-center gap-1.5 pt-1">
          {slides.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`اسلاید ${idx + 1}`}
              onClick={() => setActive(idx)}
              className={`h-2 rounded-full transition-all cursor-pointer ${
                idx === active ? "w-7 bg-accent" : "w-2 bg-outline-variant hover:bg-outline"
              }`}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
