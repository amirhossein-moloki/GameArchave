import { useState } from 'react';
import { Expand, ImageOff, Play } from 'lucide-react';
import type { GameMedia } from '@/types/game';

interface GameMediaCardProps {
  media: GameMedia;
  badgeLabel?: string;
  onSelect: () => void;
}

export function GameMediaCard({ media, badgeLabel, onSelect }: GameMediaCardProps) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  const isVideo = media.type === 'trailer' || media.type === 'gameplay' || media.type === 'video';
  const thumbSrc = isVideo ? media.thumbnailUrl : media.url;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[#292930] bg-[#131317] text-start transition-all duration-200 hover:-translate-y-0.5 hover:border-[#38bdf8]/60 hover:shadow-[0_14px_36px_rgba(0,0,0,0.45)] cursor-pointer"
    >
      <div className="relative aspect-video w-full overflow-hidden bg-[#0a0a0c]">
        {!loaded && !error && thumbSrc && (
          <div className="absolute inset-0 animate-pulse bg-[#1b1b21]" />
        )}

        {thumbSrc && !error ? (
          <img
            src={thumbSrc}
            alt={media.altText || media.title || 'Game media'}
            loading="lazy"
            onLoad={() => setLoaded(true)}
            onError={() => {
              setLoaded(true);
              setError(true);
            }}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-[#131317] text-slate-500">
            <ImageOff className="h-7 w-7" aria-hidden="true" />
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a0a0c]/85 via-transparent to-transparent" />

        {badgeLabel && (
          <span className="absolute top-3 start-3 rounded-full border border-[#292930] bg-[#0a0a0c]/80 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-200 backdrop-blur-md">
            {badgeLabel}
          </span>
        )}

        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-[#0a0a0c]/75 text-white backdrop-blur-md transition-transform duration-200 group-hover:scale-110 group-hover:border-[#38bdf8]">
            {isVideo ? (
              <Play className="h-5 w-5 fill-white ms-0.5" aria-hidden="true" />
            ) : (
              <Expand className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
        </span>
      </div>

      {media.title && (
        <div className="p-3.5">
          <p className="text-sm font-semibold text-slate-200 line-clamp-1 group-hover:text-white">
            {media.title}
          </p>
        </div>
      )}
    </button>
  );
}
