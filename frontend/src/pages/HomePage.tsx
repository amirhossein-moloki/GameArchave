import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bookmark, Compass, LayoutGrid, List, Sparkles } from 'lucide-react';
import { GameArchiveCard } from '@/components/GameArchiveCard';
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
  const [essentials, setEssentials] = useState<GameSummary[]>([]);
  const [catalog, setCatalog] = useState<GameSummary[]>([]);
  const [platform, setPlatform] = useState<string>('');
  const [sort, setSort] = useState<SortOption>('newest');
  const [viewMode, setViewMode] = useState<'grid' | 'compact'>('grid');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [featRes, essRes, catRes] = await Promise.all([
        fetchGames({ lang, featured: true, perPage: 3, sort: 'newest' }),
        fetchGames({ lang, perPage: 2, sort: 'most_liked' }),
        fetchGames({ lang, platform: platform || undefined, sort, perPage: 8 }),
      ]);
      setFeatured(featRes.items);
      setEssentials(essRes.items);
      setCatalog(catRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load archive');
    } finally {
      setLoading(false);
    }
  }, [lang, platform, sort]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  return (
    <div className="space-y-16">
      <Ps5Hero lang={lang} />

      {error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-8 text-center">
          <h2 className="font-display text-lg font-bold text-white">{t.apiErrorTitle}</h2>
          <p className="mt-1 text-sm text-rose-200/80">{error}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="mt-4 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-white cursor-pointer"
          >
            {t.retry}
          </button>
        </div>
      ) : (
        <>
          {/* 1. Asymmetric Featured Archive */}
          {(loading || featured.length > 0) && (
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-400/15 pb-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.featuredTitle}</span>
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                    {t.featuredTitle}
                  </h2>
                  <p className="mt-0.5 text-sm text-zinc-400">{t.featuredSubtitle}</p>
                </div>
                <Link
                  to="/games?featured=1"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-200 hover:text-zinc-200"
                >
                  <span>{t.viewAll}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </Link>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-4">
                  <div className="aspect-[16/11] animate-pulse rounded-2xl bg-zinc-900/70 lg:col-span-2" />
                  <div className="aspect-[3/4] animate-pulse rounded-2xl bg-zinc-900/70" />
                  <div className="aspect-[3/4] animate-pulse rounded-2xl bg-zinc-900/70" />
                </div>
              ) : (
                <div className="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {featured.map((game, i) => (
                    <div key={game.id} className={i === 0 ? 'h-full sm:col-span-2' : 'h-full'}>
                      <GameArchiveCard
                        game={game}
                        variant={i === 0 ? 'featured' : 'standard'}
                        eyebrowLabel={t.featuredTitle}
                        index={i}
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 2. PlayStation Essentials (Editorial 2-up Showcase) */}
          {(loading || essentials.length > 0) && (
            <section className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-400/15 pb-4">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200">
                    <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.essentialsTitle}</span>
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                    {t.essentialsTitle}
                  </h2>
                  <p className="mt-0.5 text-sm text-zinc-400">{t.essentialsSubtitle}</p>
                </div>
                <Link
                  to="/games?sort=most_liked"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-200 hover:text-zinc-200"
                >
                  <span>{t.sortMostLiked}</span>
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                </Link>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div className="aspect-[16/10] animate-pulse rounded-2xl bg-zinc-900/70" />
                  <div className="aspect-[16/10] animate-pulse rounded-2xl bg-zinc-900/70" />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {essentials.map((game, i) => (
                    <GameArchiveCard
                      key={game.id}
                      game={game}
                      variant="editorial"
                      eyebrowLabel={t.essentialsTitle}
                      index={i}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 3. Browse the Collection (Standard Grid + Compact Archive Row toggle) */}
          <section className="space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-400/15 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200">
                  <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.catalogTitle}</span>
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                  {t.catalogTitle}
                </h2>
                <p className="mt-0.5 text-sm text-zinc-400">{t.catalogSubtitle}</p>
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
                        ? 'bg-zinc-100 text-zinc-950 shadow-[0_4px_14px_rgba(255,255,255,0.12)]'
                        : 'border border-zinc-400/20 bg-zinc-900/70 text-zinc-300 hover:border-white/35 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}

                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortOption)}
                  aria-label={t.sortLabel}
                  className="rounded-xl border border-zinc-400/20 bg-zinc-900/80 px-3 py-1.5 text-xs font-semibold text-zinc-200 focus:border-sky-400 focus:outline-none"
                >
                  <option value="newest">{t.sortNewest}</option>
                  <option value="most_liked">{t.sortMostLiked}</option>
                  <option value="az">{t.sortAz}</option>
                  <option value="za">{t.sortZa}</option>
                </select>

                <div className="inline-flex rounded-xl border border-zinc-400/20 bg-zinc-900/80 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label={t.viewGrid}
                    aria-pressed={viewMode === 'grid'}
                    className={`rounded-lg p-1.5 cursor-pointer ${
                      viewMode === 'grid' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('compact')}
                    aria-label={t.viewList}
                    aria-pressed={viewMode === 'compact'}
                    className={`rounded-lg p-1.5 cursor-pointer ${
                      viewMode === 'compact' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <List className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[0, 1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="aspect-[3/4] animate-pulse rounded-2xl border border-zinc-400/10 bg-zinc-900/70"
                  />
                ))}
              </div>
            ) : catalog.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-zinc-400/20 bg-zinc-900/40 p-10 text-center">
                <h3 className="font-display text-lg font-bold text-white">{t.noResultsTitle}</h3>
                <p className="mt-1 text-sm text-zinc-400">{t.noResultsBody}</p>
                <button
                  type="button"
                  onClick={() => setPlatform('')}
                  className="mt-4 rounded-xl bg-zinc-800 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-700 cursor-pointer"
                >
                  {t.resetFilters}
                </button>
              </div>
            ) : viewMode === 'compact' ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {catalog.map((game, i) => (
                  <GameArchiveCard key={game.id} game={game} variant="compact" index={i} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {catalog.map((game, i) => (
                  <GameArchiveCard key={game.id} game={game} variant="standard" index={i} />
                ))}
              </div>
            )}

            <div className="flex justify-center pt-2">
              <Link
                to="/games"
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-400/25 bg-zinc-900/80 px-6 py-3 text-sm font-semibold text-white hover:border-white/40 hover:bg-zinc-800 transition-colors"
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
