import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { GameArchiveCard } from '@/components/GameArchiveCard';
import { fetchFavorites } from '@/lib/api';
import { copy } from '@/lib/i18n';
import type { GameSummary, Lang } from '@/types/game';

interface FavoritesPageProps {
  lang: Lang;
}

export function FavoritesPage({ lang }: FavoritesPageProps) {
  const t = copy[lang];
  const [games, setGames] = useState<GameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchFavorites(lang);
      setGames(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load favorites');
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLikeUpdated = (gameId: number, liked: boolean) => {
    if (!liked) {
      setGames((prev) => prev.filter((g) => g.id !== gameId));
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-zinc-400/15 pb-5">
        <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-400">
          <Heart className="h-3.5 w-3.5 fill-rose-400" aria-hidden="true" />
          <span>{t.navFavorites}</span>
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold text-white sm:text-4xl">
          {t.favoritesTitle}
        </h1>
        <p className="mt-1 text-sm text-zinc-400">{t.favoritesSubtitle}</p>
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-8 text-center">
          <p className="text-sm text-rose-200">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="mt-4 rounded-xl bg-zinc-100 text-zinc-950 hover:bg-white px-4 py-2 text-sm font-semibold text-white cursor-pointer"
          >
            {t.retry}
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((n) => (
            <div
              key={n}
              className="aspect-[3/4] animate-pulse rounded-2xl border border-zinc-400/10 bg-zinc-900/70"
            />
          ))}
        </div>
      ) : games.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-400/20 bg-zinc-900/40 p-12 text-center">
          <h2 className="font-display text-xl font-bold text-white">{t.favoritesEmptyTitle}</h2>
          <p className="mt-1.5 text-sm text-zinc-400">{t.favoritesEmptyBody}</p>
          <Link
            to="/games"
            className="mt-5 inline-flex rounded-xl bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-semibold text-white hover:bg-white"
          >
            {t.heroCtaSecondary}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {games.map((game, i) => (
            <GameArchiveCard
              key={game.id}
              game={game}
              variant="standard"
              index={i}
              onLikeUpdated={handleLikeUpdated}
            />
          ))}
        </div>
      )}
    </div>
  );
}
