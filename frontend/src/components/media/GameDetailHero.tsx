import { useState } from 'react';
import { Calendar, Gamepad2, Heart, ShieldCheck, Tag } from 'lucide-react';
import { copy } from '@/lib/i18n';
import type { GameDetail, Lang } from '@/types/game';

interface GameDetailHeroProps {
  detail: GameDetail;
  lang: Lang;
  likePending: boolean;
  onToggleLike: () => void;
}

export function GameDetailHero({
  detail,
  lang,
  likePending,
  onToggleLike,
}: GameDetailHeroProps) {
  const t = copy[lang];
  const game = detail.summary;
  const [activeCover, setActiveCover] = useState<'ps5' | 'ps4'>(
    game.ps5_cover_path ? 'ps5' : 'ps4',
  );
  const [imgError, setImgError] = useState(false);

  const coverPath =
    activeCover === 'ps5'
      ? game.ps5_cover_path || game.ps4_cover_path
      : game.ps4_cover_path || game.ps5_cover_path;
  const coverUrl = coverPath ? `/media/${coverPath}` : null;

  return (
    <section className="grid grid-cols-1 gap-8 rounded-3xl border border-[#292930] bg-gradient-to-br from-[#131317] via-[#0e0e12] to-[#05070c] p-6 sm:p-10 lg:grid-cols-[320px_1fr]">
      <div className="space-y-3">
        <div className="aspect-[3/4] overflow-hidden rounded-2xl border border-[#292930] bg-[#05070c] shadow-2xl">
          {coverUrl && !imgError ? (
            <img
              src={coverUrl}
              alt={game.title}
              onError={() => setImgError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center">
              <Gamepad2 className="h-12 w-12 text-slate-400" aria-hidden="true" />
              <span className="font-display text-lg font-bold text-slate-200">{game.title}</span>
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
              className={`flex-1 rounded-xl py-2 text-xs font-bold cursor-pointer transition-colors ${
                activeCover === 'ps5'
                  ? 'bg-slate-100 text-zinc-950'
                  : 'border border-[#292930] bg-[#1b1b21] text-slate-300 hover:text-white'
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
              className={`flex-1 rounded-xl py-2 text-xs font-bold cursor-pointer transition-colors ${
                activeCover === 'ps4'
                  ? 'bg-slate-100 text-zinc-950'
                  : 'border border-[#292930] bg-[#1b1b21] text-slate-300 hover:text-white'
              }`}
            >
              PS4 Cover
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-col justify-center space-y-5">
        <div className="text-xs font-bold uppercase tracking-widest text-sky-400">
          {t.archiveEntry}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {game.platforms.map((p) => (
            <span
              key={p.id}
              className="rounded-lg border border-[#292930] bg-[#1b1b21] px-3 py-1 text-xs font-bold text-slate-200"
            >
              {p.name}
            </span>
          ))}
          {game.age_rating_label && (
            <span className="inline-flex items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {game.age_rating_label}
            </span>
          )}
        </div>

        <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
          {game.title}
        </h1>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-300">
          {game.release_date && (
            <div className="inline-flex items-center gap-2">
              <Calendar className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span className="font-semibold text-slate-400">{t.releaseDate}:</span>
              <span className="tabular-nums">{game.release_date}</span>
            </div>
          )}

          {detail.categories.length > 0 && (
            <div className="inline-flex flex-wrap items-center gap-1.5">
              <Tag className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <span className="font-semibold text-slate-400">{t.genres}:</span>
              {detail.categories.map((c) => (
                <span
                  key={c.id}
                  className="rounded-md bg-[#1b1b21] px-2 py-0.5 text-xs font-medium text-slate-200"
                >
                  {lang === 'en' && c.name_en ? c.name_en : c.name_fa}
                </span>
              ))}
            </div>
          )}
        </div>

        {detail.game_modes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-semibold">{t.gameModes}:</span>
            {detail.game_modes.map((m) => (
              <span key={m.id} className="rounded-md border border-[#292930] px-2 py-0.5 text-slate-300">
                {lang === 'en' && m.name_en ? m.name_en : m.name_fa}
              </span>
            ))}
          </div>
        )}

        <div>
          <button
            type="button"
            onClick={onToggleLike}
            disabled={likePending}
            aria-pressed={game.is_liked}
            className={`inline-flex items-center gap-2.5 rounded-xl border px-5 py-2.5 text-sm font-bold tabular-nums transition-colors cursor-pointer ${
              game.is_liked
                ? 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                : 'border-[#292930] bg-[#1b1b21] text-white hover:border-rose-400/60'
            }`}
          >
            <Heart
              className={`h-4 w-4 ${game.is_liked ? 'fill-rose-400 text-rose-400' : ''}`}
              aria-hidden="true"
            />
            <span>{game.like_count}</span>
          </button>
        </div>

        <div className="border-t border-[#292930] pt-5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            {t.overview}
          </h2>
          <p className="mt-2.5 max-w-2xl whitespace-pre-line text-base leading-relaxed text-slate-200">
            {game.description}
          </p>
        </div>
      </div>
    </section>
  );
}
