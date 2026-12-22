import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, X } from 'lucide-react';
import { GameScreenshotGrid } from '@/components/media/GameScreenshotGrid';
import { copy } from '@/lib/i18n';
import type { GameMedia, Lang } from '@/types/game';

interface GameMediaGalleryProps {
  screenshots: GameMedia[];
  lang: Lang;
}

export function GameMediaGallery({ screenshots, lang }: GameMediaGalleryProps) {
  const t = copy[lang];
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (activeIndex === null) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveIndex(null);
      } else if (e.key === 'ArrowRight') {
        setActiveIndex((prev) =>
          prev === null ? null : (prev + 1) % screenshots.length,
        );
      } else if (e.key === 'ArrowLeft') {
        setActiveIndex((prev) =>
          prev === null ? null : (prev - 1 + screenshots.length) % screenshots.length,
        );
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activeIndex, screenshots.length]);

  if (screenshots.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#292930] bg-[#131317]/60 p-10 text-center">
        <ImageOff className="h-7 w-7 text-slate-500" aria-hidden="true" />
        <p className="text-sm text-slate-400">{t.noScreenshots}</p>
      </div>
    );
  }

  const activeItem = activeIndex !== null ? screenshots[activeIndex] : null;

  return (
    <>
      <GameScreenshotGrid
        screenshots={screenshots}
        onSelectIndex={(idx) => setActiveIndex(idx)}
      />

      {activeItem && activeIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title || t.tabScreenshots}
          onClick={() => setActiveIndex(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070c]/95 p-4 backdrop-blur-md"
        >
          <button
            type="button"
            onClick={() => setActiveIndex(null)}
            aria-label={t.close}
            className="absolute top-4 end-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#292930] bg-[#131317] text-white hover:border-[#38bdf8] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          {screenshots.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex((activeIndex - 1 + screenshots.length) % screenshots.length);
                }}
                aria-label={t.prev}
                className="absolute start-4 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full border border-[#292930] bg-[#131317]/90 text-white hover:border-[#38bdf8] cursor-pointer"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIndex((activeIndex + 1) % screenshots.length);
                }}
                aria-label={t.next}
                className="absolute end-4 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full border border-[#292930] bg-[#131317]/90 text-white hover:border-[#38bdf8] cursor-pointer"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[86vh] max-w-5xl space-y-3 text-center"
          >
            <img
              src={activeItem.url}
              alt={activeItem.altText || activeItem.title || ''}
              className="mx-auto max-h-[78vh] w-auto rounded-2xl border border-[#292930] object-contain shadow-2xl"
            />
            <div className="flex items-center justify-center gap-3 text-xs text-slate-300">
              {activeItem.title && <span className="font-semibold text-white">{activeItem.title}</span>}
              <span className="tabular-nums text-slate-400">
                {activeIndex + 1} / {screenshots.length}
              </span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
