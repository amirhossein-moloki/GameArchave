import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Calendar, Gamepad2, Heart } from 'lucide-react';
import { getPrimaryCoverUrl, toggleGameLike } from '@/lib/api';
import type { GameSummary } from '@/types/game';

export type ArchiveCardVariant = 'featured' | 'standard' | 'compact' | 'editorial';

interface GameArchiveCardProps {
  game: GameSummary;
  variant?: ArchiveCardVariant;
  eyebrowLabel?: string;
  onLikeUpdated?: (gameId: number, liked: boolean, likeCount: number) => void;
  index?: number;
}

function PlatformChips({ platforms }: { platforms: GameSummary['platforms'] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {platforms.map((p) => (
        <span
          key={p.id}
          className={`rounded-md px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase backdrop-blur-md ${
            p.code === 'ps5'
              ? 'bg-[#0070d1]/35 text-sky-200 border border-sky-400/40'
              : 'bg-slate-900/75 text-slate-300 border border-slate-500/35'
          }`}
        >
          {p.code}
        </span>
      ))}
    </div>
  );
}

export function GameArchiveCard({
  game,
  variant = 'standard',
  eyebrowLabel,
  onLikeUpdated,
  index = 0,
}: GameArchiveCardProps) {
  const [imgError, setImgError] = useState(false);
  const [pending, setPending] = useState(false);
  const [liked, setLiked] = useState(game.is_liked);
  const [likeCount, setLikeCount] = useState(game.like_count);

  const coverUrl = getPrimaryCoverUrl(game);
  const releaseYear = game.release_date ? game.release_date.slice(0, 4) : null;

  const handleLike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (pending) return;
    setPending(true);
    try {
      const updated = await toggleGameLike(game.id, liked);
      setLiked(updated.liked);
      setLikeCount(updated.like_count);
      onLikeUpdated?.(game.id, updated.liked, updated.like_count);
    } catch {
      // Preserve current state on network failure
    } finally {
      setPending(false);
    }
  };

  const renderArtwork = (className: string) =>
    coverUrl && !imgError ? (
      <img
        src={coverUrl}
        alt={game.title}
        onError={() => setImgError(true)}
        className={className}
      />
    ) : (
      <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0b1b3d] via-[#080f22] to-[#050814] p-4 text-center">
        <Gamepad2 className="h-9 w-9 text-sky-400/60" aria-hidden="true" />
        <span className="font-display text-xs font-semibold text-slate-300 line-clamp-2">
          {game.title}
        </span>
      </div>
    );

  const likeButton = (
    <button
      type="button"
      onClick={handleLike}
      disabled={pending}
      aria-pressed={liked}
      aria-label={`Favorite ${game.title}`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums backdrop-blur-md transition-colors cursor-pointer ${
        liked
          ? 'border-rose-400/60 bg-rose-500/25 text-rose-200'
          : 'border-white/15 bg-[#050814]/65 text-slate-200 hover:border-rose-400/50 hover:text-white'
      }`}
    >
      <Heart
        className={`h-3.5 w-3.5 ${liked ? 'fill-rose-400 text-rose-400' : ''}`}
        aria-hidden="true"
      />
      <span>{likeCount}</span>
    </button>
  );

  // 1. Compact Archive Row (for dense list browsing)
  if (variant === 'compact') {
    return (
      <motion.article
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: Math.min(index * 0.03, 0.18) }}
        className="group flex items-center gap-4 rounded-2xl bg-[#0a1122]/75 p-3 transition-colors hover:bg-[#101b36] ring-1 ring-white/5 hover:ring-sky-400/30"
      >
        <Link
          to={`/games/${game.slug}`}
          className="relative h-20 w-16 shrink-0 overflow-hidden rounded-xl bg-[#050814]"
        >
          {renderArtwork('h-full w-full object-cover transition-transform duration-300 group-hover:scale-105')}
        </Link>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <PlatformChips platforms={game.platforms} />
            {releaseYear && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-400 tabular-nums">
                <Calendar className="h-3 w-3" aria-hidden="true" />
                {releaseYear}
              </span>
            )}
            {game.age_rating_label && (
              <span className="text-[11px] font-semibold text-amber-300/90">
                {game.age_rating_label}
              </span>
            )}
          </div>

          <h3 className="font-display text-base font-bold text-white truncate">
            <Link to={`/games/${game.slug}`} className="hover:text-sky-300 transition-colors">
              {game.title}
            </Link>
          </h3>

          {game.description && (
            <p className="text-xs text-slate-400 line-clamp-1">{game.description}</p>
          )}
        </div>

        <div className="shrink-0">{likeButton}</div>
      </motion.article>
    );
  }

  // 2. Editorial Game Card (wide curated archive entry)
  if (variant === 'editorial') {
    return (
      <motion.article
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: Math.min(index * 0.05, 0.2) }}
        className="group relative overflow-hidden rounded-2xl bg-[#070d1d] ring-1 ring-white/10 transition-all duration-300 hover:ring-sky-400/45 hover:shadow-[0_20px_50px_rgba(0,112,209,0.22)]"
      >
        <Link to={`/games/${game.slug}`} className="relative block aspect-[16/10] w-full overflow-hidden">
          {renderArtwork('h-full w-full object-cover transition-transform duration-500 group-hover:scale-105')}
          <div className="absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/55 to-transparent" />

          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
            {eyebrowLabel ? (
              <span className="rounded-full bg-[#0070d1]/35 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-200 backdrop-blur-md ring-1 ring-sky-400/40">
                {eyebrowLabel}
              </span>
            ) : (
              <span />
            )}
            <div onClick={(e) => e.preventDefault()}>{likeButton}</div>
          </div>

          <div className="absolute inset-x-0 bottom-0 p-5 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <PlatformChips platforms={game.platforms} />
              {releaseYear && (
                <span className="text-xs font-medium text-slate-300 tabular-nums">
                  {releaseYear}
                </span>
              )}
              {game.age_rating_label && (
                <span className="text-[11px] font-semibold text-amber-300">
                  &bull; {game.age_rating_label}
                </span>
              )}
            </div>
            <h3 className="font-display text-xl font-bold text-white sm:text-2xl group-hover:text-sky-200 transition-colors">
              {game.title}
            </h3>
            {game.description && (
              <p className="text-xs sm:text-sm text-slate-300/90 line-clamp-2 max-w-xl">
                {game.description}
              </p>
            )}
          </div>
        </Link>
      </motion.article>
    );
  }

  // 3. Featured & Standard Archive Cards (artwork-dominant full-bleed with progressive hover reveal)
  const isFeatured = variant === 'featured';

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.24) }}
      className={`group relative overflow-hidden rounded-2xl bg-[#070d1d] ring-1 ring-white/10 transition-all duration-300 hover:-translate-y-1 hover:ring-sky-400/50 hover:shadow-[0_18px_46px_rgba(0,112,209,0.24)] ${
        isFeatured ? 'aspect-[4/3] sm:aspect-[16/11]' : 'aspect-[3/4]'
      }`}
    >
      <Link to={`/games/${game.slug}`} className="relative block h-full w-full">
        {renderArtwork('h-full w-full object-cover transition-transform duration-500 group-hover:scale-105')}

        {/* Atmospheric archive gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/45 to-transparent opacity-95 transition-opacity duration-300" />

        {/* Top bar: archive badge + like button */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 p-3.5">
          {eyebrowLabel ? (
            <span className="rounded-full bg-[#050814]/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300 backdrop-blur-md ring-1 ring-sky-400/35">
              {eyebrowLabel}
            </span>
          ) : game.age_rating_label ? (
            <span className="rounded-full bg-[#050814]/70 px-2.5 py-0.5 text-[10px] font-semibold text-amber-300 backdrop-blur-md ring-1 ring-amber-400/30">
              {game.age_rating_label}
            </span>
          ) : (
            <span />
          )}

          <div onClick={(e) => e.preventDefault()}>{likeButton}</div>
        </div>

        {/* Bottom metadata overlaid directly on artwork */}
        <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <PlatformChips platforms={game.platforms} />
            {releaseYear && (
              <span className="ms-auto inline-flex items-center gap-1 text-xs font-medium text-slate-300 tabular-nums">
                <Calendar className="h-3 w-3 text-sky-400/80" aria-hidden="true" />
                {releaseYear}
              </span>
            )}
          </div>

          <h3
            className={`font-display font-bold leading-snug text-white group-hover:text-sky-200 transition-colors ${
              isFeatured ? 'text-xl sm:text-2xl' : 'text-base sm:text-lg'
            }`}
          >
            {game.title}
          </h3>

          {game.description && (
            <p className="text-xs leading-relaxed text-slate-300/85 line-clamp-2 transition-all duration-300 sm:opacity-80 sm:group-hover:opacity-100">
              {game.description}
            </p>
          )}
        </div>
      </Link>
    </motion.article>
  );
}
