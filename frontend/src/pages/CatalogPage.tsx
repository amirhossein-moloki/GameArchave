import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LayoutGrid, List, Search, SlidersHorizontal } from 'lucide-react';
import { GameArchiveCard } from '@/components/GameArchiveCard';
import { fetchGames } from '@/lib/api';
import { copy } from '@/lib/i18n';
import type { GameSummary, Lang, SortOption } from '@/types/game';

interface CatalogPageProps {
  lang: Lang;
}

export function CatalogPage({ lang }: CatalogPageProps) {
  const t = copy[lang];
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get('q') || '';
  const platform = searchParams.get('platform') || '';
  const featured = searchParams.get('featured') === '1';
  const sort = (searchParams.get('sort') as SortOption) || 'newest';
  const page = Math.max(1, Number(searchParams.get('page') || '1') || 1);

  const [searchInput, setSearchInput] = useState(q);
  const [viewMode, setViewMode] = useState<'grid' | 'compact'>('grid');
  const [items, setItems] = useState<GameSummary[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(q);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchGames({
        lang,
        q,
        platform: platform || undefined,
        featured,
        sort,
        page,
        perPage: 12,
      });
      setItems(data.items);
      setTotalCount(data.total_count);
      setTotalPages(Math.max(1, data.total_pages));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load games');
    } finally {
      setLoading(false);
    }
  }, [lang, q, platform, featured, sort, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [k, v] of Object.entries(updates)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    if (!('page' in updates)) next.delete('page');
    setSearchParams(next);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ q: searchInput.trim() || null });
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-400/15 pb-5">
        <div>
          <h1 className="font-display text-3xl font-bold text-white sm:text-4xl">
            {t.catalogTitle}
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            {totalCount} {t.resultsCount}
          </p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="rounded-2xl border border-zinc-400/15 bg-[#111114]/90 p-4 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <form onSubmit={handleSearchSubmit} className="relative flex-1">
            <Search
              className="pointer-events-none absolute inset-y-0 start-3.5 my-auto h-4 w-4 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t.heroSearchPlaceholder}
              aria-label={t.heroSearchPlaceholder}
              className="w-full rounded-xl border border-zinc-400/20 bg-zinc-900/90 py-2.5 ps-10 pe-4 text-sm text-white placeholder:text-zinc-400 focus:border-sky-400 focus:outline-none"
            />
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 me-1">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              {t.platforms}:
            </span>
            {[
              { code: '', label: t.allPlatforms },
              { code: 'ps5', label: t.ps5Only },
              { code: 'ps4', label: t.ps4Only },
            ].map((tab) => (
              <button
                key={tab.code || 'all'}
                type="button"
                onClick={() => updateParams({ platform: tab.code || null })}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                  platform === tab.code
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-zinc-400/20 bg-zinc-900 text-zinc-300 hover:border-white/35'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => updateParams({ featured: featured ? null : '1' })}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                featured
                  ? 'bg-zinc-100 text-zinc-950 border border-white'
                  : 'border border-zinc-400/20 bg-zinc-900 text-zinc-300 hover:border-white/35'
              }`}
            >
              {t.featuredOnly}
            </button>

            <select
              value={sort}
              onChange={(e) => updateParams({ sort: e.target.value })}
              aria-label={t.sortLabel}
              className="rounded-xl border border-zinc-400/20 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 focus:border-sky-400 focus:outline-none"
            >
              <option value="newest">{t.sortNewest}</option>
              <option value="most_liked">{t.sortMostLiked}</option>
              <option value="az">{t.sortAz}</option>
              <option value="za">{t.sortZa}</option>
              <option value="oldest">{t.sortOldest}</option>
              <option value="recently_added">{t.sortRecent}</option>
            </select>

            <div className="inline-flex rounded-xl border border-zinc-400/20 bg-zinc-900 p-0.5">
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
      </div>

      {error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-8 text-center">
          <h2 className="font-display text-lg font-bold text-white">{t.apiErrorTitle}</h2>
          <p className="mt-1 text-sm text-rose-200/80">{error}</p>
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
          {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
            <div
              key={n}
              className="aspect-[3/4] animate-pulse rounded-2xl border border-zinc-400/10 bg-zinc-900/70"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-400/20 bg-zinc-900/40 p-12 text-center">
          <h2 className="font-display text-xl font-bold text-white">{t.noResultsTitle}</h2>
          <p className="mt-1.5 text-sm text-zinc-400">{t.noResultsBody}</p>
          <button
            type="button"
            onClick={() => setSearchParams(new URLSearchParams())}
            className="mt-5 rounded-xl bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-semibold text-white hover:bg-white cursor-pointer"
          >
            {t.resetFilters}
          </button>
        </div>
      ) : (
        <>
          {viewMode === 'compact' ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {items.map((game, i) => (
                <GameArchiveCard key={game.id} game={game} variant="compact" index={i} />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {items.map((game, i) => (
                <GameArchiveCard key={game.id} game={game} variant="standard" index={i} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <nav className="flex items-center justify-center gap-4 pt-4" aria-label="Pagination">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => updateParams({ page: String(page - 1) })}
                className="rounded-xl border border-zinc-400/20 bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                {t.prev}
              </button>
              <span className="text-sm font-semibold text-zinc-300 tabular-nums">
                {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => updateParams({ page: String(page + 1) })}
                className="rounded-xl border border-zinc-400/20 bg-zinc-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40 cursor-pointer"
              >
                {t.next}
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
