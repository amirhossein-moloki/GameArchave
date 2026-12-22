import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { Calendar, Gamepad2, Heart } from 'lucide-react';
import { getPrimaryCoverUrl, toggleGameLike } from '@/lib/api';
import type { GameSummary } from '@/types/game';

interface GameCardProps {
  game: GameSummary;
  featuredLabel?: string;
  onLikeUpdated?: (gameId: number, liked: boolean, likeCount: number) => void;
  index?: number;
}

export function GameCard({
  game,
  featuredLabel,
  onLikeUpdated,
  index = 0,
}: GameCardProps) {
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
      // Keep previous state cleanly if request fails
    } finally {
      setPending(false);
    }
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.04, 0.24) }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-slate-400/15 bg-gradient-to-b from-[#0f172a] to-[#0a1020] transition-all duration-200 hover:-translate-y-1 hover:border-sky-400/45 hover:shadow-[0_16px_40px_rgba(0,112,209,0.2)]"
    >
      <Link
        to={`/games/${game.slug}`}
        className="relative block aspect-[3/4] w-full overflow-hidden bg-[#070b18]"
      >
        {coverUrl && !imgError ? (
          <img
            src={coverUrl}
            alt={game.title}
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#0c1a3a] via-[#0a1020] to-[#050814] p-4 text-center">
            <Gamepad2 className="h-10 w-10 text-sky-400/70" aria-hidden="true" />
            <span className="font-display text-sm font-semibold text-slate-300 line-clamp-2">
              {game.title}
            </span>
          </div>
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0a1020] via-transparent to-transparent opacity-80" />

        {game.is_featured && featuredLabel && (
          <span className="absolute top-3 start-3 rounded-full border border-sky-400/40 bg-[#050814]/80 px-2.5 py-0.5 text-[11px] font-semibold text-sky-300 backdrop-blur-md">
            {featuredLabel}
          </span>
        )}

        {game.age_rating_label && (
          <span className="absolute top-3 end-3 rounded-full border border-amber-400/40 bg-[#050814]/85 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300 backdrop-blur-md">
            {game.age_rating_label}
          </span>
        )}
      </Link>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {game.platforms.map((p) => (
            <span
              key={p.id}
              className={`rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide ${
                p.code === 'ps5'
                  ? 'bg-[#0070d1]/25 text-sky-300 border border-[#0070d1]/40'
                  : 'bg-slate-800/90 text-slate-300 border border-slate-600/40'
              }`}
            >
              {p.code.toUpperCase()}
            </span>
          ))}
          {releaseYear && (
            <span className="ms-auto inline-flex items-center gap-1 text-xs text-slate-400 tabular-nums">
              <Calendar className="h-3 w-3" aria-hidden="true" />
              {releaseYear}
            </span>
          )}
        </div>

        <h3 className="font-display text-base font-bold leading-snug text-white line-clamp-2">
          <Link to={`/games/${game.slug}`} className="hover:text-sky-300 transition-colors">
            {game.title}
          </Link>
        </h3>

        {game.description && (
          <p className="text-xs leading-relaxed text-slate-400 line-clamp-2">
            {game.description}
          </p>
        )}

        <div className="mt-auto pt-2 flex items-center justify-between border-t border-slate-400/10">
          <button
            type="button"
            onClick={handleLike}
            disabled={pending}
            aria-pressed={liked}
            aria-label={`Like ${game.title}`}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
              liked
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-300'
                : 'border-slate-400/20 bg-slate-900/80 text-slate-300 hover:border-rose-400/50 hover:text-white'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${liked ? 'fill-rose-400 text-rose-400' : ''}`}
              aria-hidden="true"
            />
            <span>{likeCount}</span>
          </button>

          <Link
            to={`/games/${game.slug}`}
            className="text-xs font-semibold text-sky-400 hover:text-sky-300 transition-colors"
          >
            {game.ps5_cover_path && game.ps4_cover_path ? 'PS5 / PS4' : 'Details'} &rarr;
          </Link>
        </div>
      </div>
    </motion.article>
  );
}
