import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Gamepad2, Heart, ShieldCheck } from 'lucide-react';
import { GameArchiveCard } from '@/components/GameArchiveCard';
import { fetchGames, toggleGameLike } from '@/lib/api';
import { copy } from '@/lib/i18n';
import type { GameSummary, Lang } from '@/types/game';

interface GameDetailPageProps {
  lang: Lang;
}

export function GameDetailPage({ lang }: GameDetailPageProps) {
  const t = copy[lang];
  const { slug } = useParams<{ slug: string }>();
  const [game, setGame] = useState<GameSummary | null>(null);
  const [related, setRelated] = useState<GameSummary[]>([]);
  const [activeCover, setActiveCover] = useState<'ps5' | 'ps4'>('ps5');
  const [imgError, setImgError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setImgError(false);

    fetchGames({ lang, perPage: 60 })
      .then((res) => {
        if (cancelled) return;
        const found = res.items.find((g) => g.slug === slug) || null;
        setGame(found);
        if (found) {
          setActiveCover(found.ps5_cover_path ? 'ps5' : 'ps4');
          setRelated(res.items.filter((g) => g.slug !== slug).slice(0, 4));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [lang, slug]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-zinc-900" />
        <div className="h-[460px] animate-pulse rounded-3xl border border-zinc-400/15 bg-zinc-900/70" />
      </div>
    );
  }

  if (!game) {
    return (
      <div className="rounded-3xl border border-zinc-400/15 bg-zinc-900/50 p-12 text-center">
        <h1 className="font-display text-2xl font-bold text-white">{t.noResultsTitle}</h1>
        <Link
          to="/games"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-semibold text-white"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          {t.backToCatalog}
        </Link>
      </div>
    );
  }

  const coverPath =
    activeCover === 'ps5'
      ? game.ps5_cover_path || game.ps4_cover_path
      : game.ps4_cover_path || game.ps5_cover_path;
  const coverUrl = coverPath ? `/media/${coverPath}` : null;

  const handleLike = async () => {
    if (pending) return;
    setPending(true);
    try {
      const updated = await toggleGameLike(game.id, game.is_liked);
      setGame({ ...game, is_liked: updated.liked, like_count: updated.like_count });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-12">
      <Link
        to="/games"
        className="inline-flex items-center gap-2 text-sm font-semibold text-zinc-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        <span>{t.backToCatalog}</span>
      </Link>

      <section className="grid grid-cols-1 gap-8 rounded-3xl border border-zinc-400/15 bg-gradient-to-br from-[#18181b] via-[#111114] to-[#09090b] p-6 sm:p-10 lg:grid-cols-[340px_1fr]">
        <div className="space-y-3">
          <div className="aspect-[3/4] overflow-hidden rounded-2xl border border-zinc-400/20 bg-[#09090b] shadow-2xl">
            {coverUrl && !imgError ? (
              <img
                src={coverUrl}
                alt={game.title}
                onError={() => setImgError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
                <Gamepad2 className="h-12 w-12 text-zinc-400" aria-hidden="true" />
                <span className="font-display text-lg font-bold text-zinc-200">{game.title}</span>
              </div>
            )}
          </div>

          {game.ps5_cover_path && game.ps4_cover_path && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setImgError(false);
                  setActiveCover('ps5');
                }}
                className={`flex-1 rounded-xl py-2 text-xs font-bold cursor-pointer ${
                  activeCover === 'ps5'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-zinc-400/20 bg-zinc-900 text-zinc-300'
                }`}
              >
                PS5 Cover
              </button>
              <button
                type="button"
                onClick={() => {
                  setImgError(false);
                  setActiveCover('ps4');
                }}
                className={`flex-1 rounded-xl py-2 text-xs font-bold cursor-pointer ${
                  activeCover === 'ps4'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-zinc-400/20 bg-zinc-900 text-zinc-300'
                }`}
              >
                PS4 Cover
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col justify-center space-y-6">
          <div className="text-xs font-bold uppercase tracking-widest text-zinc-200">
            {t.archiveEntry}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {game.platforms.map((p) => (
              <span
                key={p.id}
                className="rounded-lg border border-white/25 bg-white/10 px-3 py-1 text-xs font-bold text-zinc-200"
              >
                {p.name}
              </span>
            ))}
            {game.age_rating_label && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {game.age_rating_label}
              </span>
            )}
          </div>

          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
            {game.title}
          </h1>

          {game.release_date && (
            <div className="inline-flex items-center gap-2 text-sm text-zinc-300">
              <Calendar className="h-4 w-4 text-zinc-200" aria-hidden="true" />
              <span className="font-semibold text-zinc-400">{t.releaseDate}:</span>
              <span className="tabular-nums">{game.release_date}</span>
            </div>
          )}

          <div>
            <button
              type="button"
              onClick={handleLike}
              disabled={pending}
              aria-pressed={game.is_liked}
              className={`inline-flex items-center gap-2.5 rounded-xl border px-5 py-3 text-sm font-bold tabular-nums transition-colors cursor-pointer ${
                game.is_liked
                  ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                  : 'border-zinc-400/25 bg-zinc-900 text-white hover:border-rose-400/60'
              }`}
            >
              <Heart
                className={`h-4 w-4 ${game.is_liked ? 'fill-rose-400 text-rose-400' : ''}`}
                aria-hidden="true"
              />
              <span>{game.like_count}</span>
            </button>
          </div>

          <div className="border-t border-zinc-400/15 pt-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              {t.overview}
            </h2>
            <p className="mt-2.5 max-w-2xl whitespace-pre-line text-base leading-relaxed text-zinc-200">
              {game.description}
            </p>
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-white">{t.relatedTitles}</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item, i) => (
              <GameArchiveCard key={item.id} game={item} variant="standard" index={i} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
