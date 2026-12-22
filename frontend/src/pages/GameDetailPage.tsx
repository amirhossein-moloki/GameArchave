import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Video } from 'lucide-react';
import { GameArchiveCard } from '@/components/GameArchiveCard';
import { GameDetailHero } from '@/components/media/GameDetailHero';
import { GameMediaCard } from '@/components/media/GameMediaCard';
import { GameMediaGallery } from '@/components/media/GameMediaGallery';
import { GameMediaTabs, type MediaTabId } from '@/components/media/GameMediaTabs';
import { GameTrailerSection } from '@/components/media/GameTrailerSection';
import { GameVideoPlayer } from '@/components/media/GameVideoPlayer';
import { fetchGameDetail, toggleGameLike } from '@/lib/api';
import { copy } from '@/lib/i18n';
import { partitionGameMedia } from '@/lib/media';
import type { GameDetail, GameMedia, GameSummary, Lang } from '@/types/game';

interface GameDetailPageProps {
  lang: Lang;
}

export function GameDetailPage({ lang }: GameDetailPageProps) {
  const t = copy[lang];
  const { slug } = useParams<{ slug: string }>();
  const [detail, setDetail] = useState<GameDetail | null>(null);
  const [related, setRelated] = useState<GameSummary[]>([]);
  const [activeTab, setActiveTab] = useState<MediaTabId>('overview');
  const [activeGameplay, setActiveGameplay] = useState<GameMedia | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [likePending, setLikePending] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setActiveTab('overview');
    setActiveGameplay(null);

    fetchGameDetail(slug, lang)
      .then((res) => {
        if (cancelled) return;
        setDetail(res.detail);
        setRelated(res.related);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load archive entry');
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
        <div className="h-8 w-40 animate-pulse rounded-lg bg-[#131317]" />
        <div className="h-[460px] animate-pulse rounded-3xl border border-[#292930] bg-[#131317]" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="rounded-3xl border border-[#292930] bg-[#131317] p-12 text-center">
        <h1 className="font-display text-2xl font-bold text-white">{t.noResultsTitle}</h1>
        {error && <p className="mt-2 text-sm text-slate-400">{error}</p>}
        <Link
          to="/games"
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-100 px-5 py-2.5 text-sm font-semibold text-zinc-950"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          {t.backToCatalog}
        </Link>
      </div>
    );
  }

  const { screenshots, trailers, gameplay } = partitionGameMedia(detail);

  const tabs = [
    { id: 'overview' as const, label: t.tabOverview },
    { id: 'trailers' as const, label: t.tabTrailers, count: trailers.length },
    { id: 'screenshots' as const, label: t.tabScreenshots, count: screenshots.length },
    { id: 'gameplay' as const, label: t.tabGameplay, count: gameplay.length },
  ];

  const handleToggleLike = async () => {
    if (likePending) return;
    setLikePending(true);
    try {
      const updated = await toggleGameLike(detail.summary.id, detail.summary.is_liked);
      setDetail({
        ...detail,
        summary: {
          ...detail.summary,
          is_liked: updated.liked,
          like_count: updated.like_count,
        },
      });
    } finally {
      setLikePending(false);
    }
  };

  const showAll = activeTab === 'overview';

  return (
    <div className="space-y-10">
      <Link
        to="/games"
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
        <span>{t.backToCatalog}</span>
      </Link>

      <GameDetailHero
        detail={detail}
        lang={lang}
        likePending={likePending}
        onToggleLike={handleToggleLike}
      />

      <GameMediaTabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* Official Trailers */}
      {(showAll || activeTab === 'trailers') && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">{t.tabTrailers}</h2>
          <GameTrailerSection trailers={trailers} lang={lang} />
        </section>
      )}

      {/* Screenshots Gallery */}
      {(showAll || activeTab === 'screenshots') && (
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">{t.tabScreenshots}</h2>
          <GameMediaGallery screenshots={screenshots} lang={lang} />
        </section>
      )}

      {/* Gameplay Videos */}
      {(showAll || activeTab === 'gameplay') && (
        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold text-white">{t.tabGameplay}</h2>

          {gameplay.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[#292930] bg-[#131317]/60 p-10 text-center">
              <Video className="h-7 w-7 text-slate-500" aria-hidden="true" />
              <p className="text-sm text-slate-400">{t.noGameplay}</p>
            </div>
          ) : (
            <div className="space-y-6">
              {activeGameplay && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-base font-bold text-white">
                      {activeGameplay.title || t.gameplayFootage}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveGameplay(null)}
                      className="text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
                    >
                      {t.close}
                    </button>
                  </div>
                  <GameVideoPlayer media={activeGameplay} />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {gameplay.map((vid) => (
                  <GameMediaCard
                    key={vid.id}
                    media={vid}
                    badgeLabel={t.gameplayFootage}
                    onSelect={() => setActiveGameplay(vid)}
                  />
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Related Archive Entries */}
      {related.length > 0 && (
        <section className="space-y-5 border-t border-[#292930] pt-8">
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
