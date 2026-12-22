import { useState } from 'react';
import { Film, Play } from 'lucide-react';
import { GameVideoPlayer } from '@/components/media/GameVideoPlayer';
import { copy } from '@/lib/i18n';
import type { GameMedia, Lang } from '@/types/game';

interface GameTrailerSectionProps {
  trailers: GameMedia[];
  lang: Lang;
}

export function GameTrailerSection({ trailers, lang }: GameTrailerSectionProps) {
  const t = copy[lang];
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  if (trailers.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#292930] bg-[#131317]/60 p-10 text-center">
        <Film className="h-7 w-7 text-slate-500" aria-hidden="true" />
        <p className="text-sm text-slate-400">{t.noTrailer}</p>
      </div>
    );
  }

  const active = trailers[selectedIndex] || trailers[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="rounded-full border border-[#38bdf8]/40 bg-[#38bdf8]/15 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#38bdf8]">
            {t.officialTrailer}
          </span>
          {active.title && (
            <h3 className="font-display text-lg font-bold text-white">{active.title}</h3>
          )}
        </div>

        {trailers.length > 1 && (
          <div className="flex flex-wrap gap-2">
            {trailers.map((tr, i) => (
              <button
                key={tr.id}
                type="button"
                onClick={() => {
                  setSelectedIndex(i);
                  setIsPlaying(true);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                  i === selectedIndex
                    ? 'bg-slate-100 text-zinc-950'
                    : 'border border-[#292930] bg-[#1b1b21] text-slate-300 hover:text-white'
                }`}
              >
                {tr.title || `${t.officialTrailer} ${i + 1}`}
              </button>
            ))}
          </div>
        )}
      </div>

      {isPlaying ? (
        <GameVideoPlayer media={active} />
      ) : (
        <button
          type="button"
          onClick={() => setIsPlaying(true)}
          className="group relative block aspect-video w-full overflow-hidden rounded-2xl border border-[#292930] bg-[#05070c] text-start shadow-2xl cursor-pointer"
        >
          {active.thumbnailUrl ? (
            <img
              src={active.thumbnailUrl}
              alt={active.title || t.officialTrailer}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#131317]">
              <Film className="h-12 w-12 text-slate-500" aria-hidden="true" />
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-[#05070c]/90 via-[#05070c]/30 to-transparent" />

          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-4 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/30 bg-[#0a0a0c]/80 text-white shadow-xl backdrop-blur-md transition-transform duration-200 group-hover:scale-110 group-hover:border-[#38bdf8]">
              <Play className="h-7 w-7 fill-white ms-1" aria-hidden="true" />
            </span>
            <span className="rounded-full bg-[#0a0a0c]/75 px-4 py-1.5 text-xs font-bold tracking-wide text-slate-100 backdrop-blur-md">
              {t.watchTrailer}
            </span>
          </div>
        </button>
      )}
    </div>
  );
}
