import { useState } from 'react';
import { AlertCircle, Film } from 'lucide-react';
import type { GameMedia } from '@/types/game';

interface GameVideoPlayerProps {
  media: GameMedia;
  className?: string;
}

export function GameVideoPlayer({ media, className = '' }: GameVideoPlayerProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const isLocal = media.provider === 'local' && media.url.startsWith('/media/');
  const isEmbed = Boolean(media.embedUrl);

  if (error || (!isLocal && !isEmbed)) {
    return (
      <div
        className={`flex aspect-video w-full flex-col items-center justify-center gap-2 rounded-2xl border border-[#292930] bg-[#131317] p-6 text-center ${className}`}
      >
        <AlertCircle className="h-8 w-8 text-slate-400" aria-hidden="true" />
        <p className="text-sm font-medium text-slate-300">
          Video source unavailable or unsupported provider
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-2xl border border-[#292930] bg-[#05070c] shadow-2xl ${className}`}
    >
      {loading && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#131317]">
          <Film className="h-8 w-8 animate-pulse text-sky-400/70" aria-hidden="true" />
        </div>
      )}

      {isLocal ? (
        <video
          src={media.url}
          poster={media.thumbnailUrl}
          controls
          playsInline
          preload="metadata"
          onLoadedData={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setError(true);
          }}
          className="h-full w-full object-contain"
        />
      ) : (
        <iframe
          src={media.embedUrl}
          title={media.title || 'Game Video'}
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setLoading(false)}
          onError={() => {
            setLoading(false);
            setError(true);
          }}
          className="h-full w-full border-0"
        />
      )}
    </div>
  );
}
