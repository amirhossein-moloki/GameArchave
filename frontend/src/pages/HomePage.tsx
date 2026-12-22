import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Flame, Sparkles } from 'lucide-react';
import { GameCard } from '@/components/GameCard';
import { Ps5Hero } from '@/components/Ps5Hero';
import { fetchGames } from '@/lib/api';
import { copy } from '@/lib/i18n';
import type { GameSummary, Lang, SortOption } from '@/types/game';

interface HomePageProps {
  lang: Lang;
}

export function HomePage({ lang }: HomePageProps) {
  const t = copy[lang];
  const [featured, setFeatured] = useState<GameSummary[]>([]);
  const [catalog, setCatalog] = useState<GameSummary[]>([]);
  const [platform, setPlatform] = useState<string>('');
  const [sort, setSort] = useState<SortOption>('newest');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [featRes, catRes] = await Promise.all([
        fetchGames({ lang, featured: true, perPage: 4, sort: 'most_liked' }),
        fetchGames({ lang, platform: platform || undefined, sort, perPage: 8 }),
      ]);
      setFeatured(featRes.items);
      setCatalog(catRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load catalog');
    } finally {
      setLoading(false);
    }
  }, [lang, platform, sort]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-14">
      <Ps5Hero lang={lang} />

      {error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-8 text-center">
          <h2 className="font-display text-lg font-bold text-white">{t.apiErrorTitle}</h2>
          <p className="mt-1 text-sm text-rose-200/80">{error}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="mt-4 rounded-xl bg-[#0070d1] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1e88e5] cursor-pointer"
          >
            {t.retry}
          </button>
        </div>
      ) : (
        <>
          {/* Featured Showcase */}
          {(loading || featured.length > 0) && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-400/15 pb-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-400">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.featuredTitle}</span>
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                    {t.featuredTitle}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-400">{t.featuredSubtitle}</p>
                </div>
                <Link
                  to="/games?featured=1"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-400 hover:text-sky-300"
                >
                  <span>{t.viewAll}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </Link>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {[0, 1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="aspect-[3/4] animate-pulse rounded-2xl border border-slate-400/10 bg-slate-900/70"
                    />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {featured.map((game, i) => (
                    <GameCard
                      key={game.id}
                      game={game}
                      featuredLabel={t.featuredTitle}
                      index={i}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Live Catalog Discovery */}
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-400/15 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-400">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.catalogTitle}</span>
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                  {t.catalogTitle}
                </h2>
                <p className="mt-0.5 text-sm text-slate-400">{t.catalogSubtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[
                  { code: '', label: t.allPlatforms },
                  { code: 'ps5', label: t.ps5Only },
                  { code: 'ps4', label: t.ps4Only },
                ].map((tab) => (
                  <button
                    key={tab.code || 'all'}
                    type="button"
                    onClick={() => setPlatform(tab.code)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                      platform === tab.code
                        ? 'bg-[#0070d1] text-white shadow-[0_4px_14px_rgba(0,112,209,0.4)]'
                        : 'border border-slate-400/20 bg-slate-900/70 text-slate-300 hover:border-sky-400/50 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}

                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortOption)}
                  aria-label={t.sortLabel}
                  className="rounded-xl border border-slate-400/20 bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-slate-200 focus:border-sky-400 focus:outline-none"
                >
                  <option value="newest">{t.sortNewest}</option>
                  <option value="most_liked">{t.sortMostLiked}</option>
                  <option value="az">{t.sortAz}</option>
                  <option value="za">{t.sortZa}</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="aspect-[3/4] animate-pulse rounded-2xl border border-slate-400/10 bg-slate-900/70"
                  />
                ))}
              </div>
            ) : catalog.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-400/20 bg-slate-900/40 p-10 text-center">
                <h3 className="font-display text-lg font-bold text-white">{t.noResultsTitle}</h3>
                <p className="mt-1 text-sm text-slate-400">{t.noResultsBody}</p>
                <button
                  type="button"
                  onClick={() => setPlatform('')}
                  className="mt-4 rounded-xl bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
                >
                  {t.resetFilters}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {catalog.map((game, i) => (
                  <GameCard key={game.id} game={game} index={i} />
                ))}
              </div>
            )}

            <div className="flex justify-center pt-2">
              <Link
                to="/games"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-400/25 bg-slate-900/80 px-6 py-3 text-sm font-semibold text-white hover:border-sky-400/60 hover:bg-slate-800 transition-colors"
              >
                <span>{t.viewAll}</span>
                <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
