import type {
  GameDetailResponse,
  GameSummary,
  Lang,
  LikeState,
  PaginatedGamesResponse,
  SortOption,
} from '@/types/game';

function getCookie(name: string): string | null {
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

/**
 * Ensures the double-submit CSRF cookie (`phonepro_csrf`) exists for guest like mutations.
 */
export function ensureCsrfToken(): string {
  const existing = getCookie('phonepro_csrf');
  if (existing) return existing;
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const token = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  document.cookie = `phonepro_csrf=${token}; Path=/; SameSite=Lax`;
  return token;
}

export interface GamesQueryParams {
  lang: Lang;
  q?: string;
  platform?: string;
  featured?: boolean;
  sort?: SortOption;
  page?: number;
  perPage?: number;
}

export async function fetchGames(params: GamesQueryParams): Promise<PaginatedGamesResponse> {
  const qs = new URLSearchParams();
  qs.set('lang', params.lang);
  if (params.q?.trim()) qs.set('q', params.q.trim());
  if (params.platform?.trim()) qs.set('platform', params.platform.trim());
  if (params.featured) qs.set('featured', 'true');
  if (params.sort) qs.set('sort', params.sort);
  if (params.page && params.page > 1) qs.set('page', String(params.page));
  if (params.perPage) qs.set('per_page', String(params.perPage));

  const res = await fetch(`/api/games?${qs.toString()}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`API error (${res.status})`);
  }
  return res.json();
}

export async function fetchGameDetail(slug: string, lang: Lang): Promise<GameDetailResponse> {
  const res = await fetch(`/api/games/${encodeURIComponent(slug)}?lang=${lang}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`API error (${res.status})`);
  }
  return res.json();
}

export async function fetchFavorites(lang: Lang): Promise<GameSummary[]> {
  const res = await fetch(`/api/favorites?lang=${lang}`, {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`API error (${res.status})`);
  }
  return res.json();
}

export async function toggleGameLike(gameId: number, currentlyLiked: boolean): Promise<LikeState> {
  const csrf = ensureCsrfToken();
  const res = await fetch(`/api/games/${gameId}/like`, {
    method: currentlyLiked ? 'DELETE' : 'POST',
    credentials: 'same-origin',
    headers: {
      'X-CSRF-Token': csrf,
      Accept: 'application/json',
    },
  });
  if (!res.ok) {
    throw new Error(`Like failed (${res.status})`);
  }
  return res.json();
}

export function getPrimaryCoverUrl(game: GameSummary): string | null {
  const path = game.ps5_cover_path || game.ps4_cover_path;
  return path ? `/media/${path}` : null;
}
