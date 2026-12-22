import type { GameDetail, GameSummary } from '@/types/game';

export interface AdminSession {
  username: string;
  role: string;
  is_super_admin: boolean;
  csrf_token: string;
}

export interface DashboardStats {
  total_games: number;
  published_games: number;
  draft_games: number;
  archived_games: number;
  total_likes: number;
  active_categories: number;
}

export interface AdminDashboardData {
  stats: DashboardStats;
  games: GameSummary[];
  total_count: number;
}

export async function adminMe(): Promise<AdminSession | null> {
  const res = await fetch('/api/admin/me', { credentials: 'same-origin' });
  if (res.status === 401) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function adminLogin(username: string, password: string): Promise<AdminSession> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Invalid username or password');
  }
  return res.json();
}

export async function adminLogout(csrfToken: string): Promise<void> {
  await fetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrfToken },
  });
}

export async function fetchAdminDashboard(status?: string, q?: string): Promise<AdminDashboardData> {
  const qs = new URLSearchParams();
  if (status) qs.set('status', status);
  if (q?.trim()) qs.set('q', q.trim());
  const res = await fetch(`/api/admin/dashboard?${qs.toString()}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fetchAdminGameDetail(gameId: number): Promise<GameDetail> {
  const res = await fetch(`/api/admin/games/${gameId}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function updateGameStatus(
  gameId: number,
  status: string,
  csrfToken: string,
): Promise<void> {
  const res = await fetch(`/api/admin/games/${gameId}/status`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export async function toggleGameFeatured(gameId: number, csrfToken: string): Promise<boolean> {
  const res = await fetch(`/api/admin/games/${gameId}/featured`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrfToken },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return !!data.is_featured;
}

export async function addExternalMedia(
  gameId: number,
  externalUrl: string,
  title: string,
  csrfToken: string,
): Promise<void> {
  const fd = new FormData();
  fd.append('media_type', 'video');
  fd.append('source_type', 'external_url');
  fd.append('external_url', externalUrl);
  fd.append('title', title);
  const res = await fetch(`/api/admin/games/${gameId}/media`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrfToken },
    body: fd,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Upload failed (${res.status})`);
  }
}

export async function uploadImageMedia(
  gameId: number,
  file: File,
  title: string,
  csrfToken: string,
): Promise<void> {
  const fd = new FormData();
  fd.append('media_type', 'image');
  fd.append('source_type', 'uploaded_file');
  fd.append('title', title);
  fd.append('alt_text', title);
  fd.append('file', file);
  const res = await fetch(`/api/admin/games/${gameId}/media`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrfToken },
    body: fd,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Upload failed (${res.status})`);
  }
}

export async function deleteAdminMedia(mediaId: number, csrfToken: string): Promise<void> {
  const res = await fetch(`/api/admin/media/${mediaId}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrfToken },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export function slugifyFromTitle(title: string): string {
  return title
    .replace(/['’™®]/g, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/g, '');
}

export interface CreateGameInput {
  slug?: string;
  title_en: string;
  description_en: string;
  title_fa: string;
  description_fa: string;
  release_date?: string;
  status?: 'draft' | 'published';
  is_featured?: boolean;
  platform_ids: number[];
}

export async function createAdminGame(
  input: CreateGameInput,
  csrfToken: string,
): Promise<{ id: number; slug: string }> {
  const res = await fetch('/api/admin/games', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Create failed (${res.status})`);
  }
  return res.json();
}

export async function deleteAdminGame(gameId: number, csrfToken: string): Promise<void> {
  const res = await fetch(`/api/admin/games/${gameId}`, {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: { 'X-CSRF-Token': csrfToken },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}
