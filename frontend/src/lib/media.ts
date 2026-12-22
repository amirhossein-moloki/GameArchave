import type { BackendMediaItem, GameDetail, GameMedia } from '@/types/game';

const SAFE_ID_RE = /^[A-Za-z0-9_-]{4,64}$/;

export function buildSafeEmbedUrl(
  provider: BackendMediaItem['embed_provider'],
  embedId: string | null,
): string | null {
  if (!provider || !embedId || !SAFE_ID_RE.test(embedId)) return null;
  switch (provider) {
    case 'youtube':
      return `https://www.youtube-nocookie.com/embed/${embedId}?rel=0&modestbranding=1`;
    case 'vimeo':
      return `https://player.vimeo.com/video/${embedId}`;
    case 'aparat':
      return `https://www.aparat.com/video/video/embed/videohash/${embedId}/vt/frame`;
    default:
      return null;
  }
}

function getVideoThumbnail(item: BackendMediaItem): string | undefined {
  if (item.thumbnail_path) {
    return `/media/${item.thumbnail_path}`;
  }
  if (item.embed_provider === 'youtube' && item.embed_id && SAFE_ID_RE.test(item.embed_id)) {
    return `https://i.ytimg.com/vi/${item.embed_id}/hqdefault.jpg`;
  }
  return undefined;
}

export function isOfficialTrailer(item: BackendMediaItem): boolean {
  return /\btrailer\b|تریلر/i.test(item.title);
}

export interface PartitionedGameMedia {
  screenshots: GameMedia[];
  trailers: GameMedia[];
  gameplay: GameMedia[];
}

export function partitionGameMedia(detail: GameDetail): PartitionedGameMedia {
  const gameId = String(detail.summary.id);
  const coverFallback =
    detail.summary.ps5_cover_path || detail.summary.ps4_cover_path
      ? `/media/${detail.summary.ps5_cover_path || detail.summary.ps4_cover_path}`
      : undefined;

  const screenshots: GameMedia[] = detail.images
    .filter((img) => img.file_path)
    .map((img) => ({
      id: String(img.id),
      gameId,
      type: 'screenshot',
      title: img.title || undefined,
      altText: img.alt_text || img.title || detail.summary.title,
      url: `/media/${img.file_path}`,
      sortOrder: img.display_order,
    }));

  const trailers: GameMedia[] = [];
  const gameplay: GameMedia[] = [];

  for (const vid of detail.videos) {
    const embedUrl = buildSafeEmbedUrl(vid.embed_provider, vid.embed_id);
    const localUrl = vid.source_type === 'uploaded_file' && vid.file_path ? `/media/${vid.file_path}` : null;
    if (!embedUrl && !localUrl) continue;

    const trailerFlag = isOfficialTrailer(vid);
    const mapped: GameMedia = {
      id: String(vid.id),
      gameId,
      type: trailerFlag ? 'trailer' : 'gameplay',
      title: vid.title || undefined,
      altText: vid.alt_text || vid.title || detail.summary.title,
      url: localUrl || vid.external_url || embedUrl || '',
      embedUrl: embedUrl || undefined,
      thumbnailUrl: getVideoThumbnail(vid) || coverFallback,
      provider: vid.embed_provider || (localUrl ? 'local' : undefined),
      isFeatured: trailerFlag,
      sortOrder: vid.display_order,
    };

    if (trailerFlag) {
      trailers.push(mapped);
    } else {
      gameplay.push(mapped);
    }
  }

  return { screenshots, trailers, gameplay };
}
