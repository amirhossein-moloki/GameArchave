import { useCallback, useEffect, useState } from 'react';
import {
  Film,
  ImagePlus,
  Lock,
  LogOut,
  Search,
  Shield,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  addExternalMedia,
  adminLogin,
  adminLogout,
  adminMe,
  createAdminGame,
  deleteAdminGame,
  deleteAdminMedia,
  fetchAdminDashboard,
  fetchAdminGameDetail,
  slugifyFromTitle,
  toggleGameFeatured,
  updateGameStatus,
  uploadImageMedia,
  type AdminDashboardData,
  type AdminSession,
} from '@/lib/adminApi';
import type { GameDetail } from '@/types/game';

export function AdminPage() {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginPending, setLoginPending] = useState(false);

  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingDash, setLoadingDash] = useState(false);

  const [editingGame, setEditingGame] = useState<GameDetail | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoTitle, setVideoTitle] = useState('');
  const [shotTitle, setShotTitle] = useState('');
  const [shotFile, setShotFile] = useState<File | null>(null);
  const [mediaMsg, setMediaMsg] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitleEn, setNewTitleEn] = useState('');
  const [newDescEn, setNewDescEn] = useState('');
  const [newTitleFa, setNewTitleFa] = useState('');
  const [newDescFa, setNewDescFa] = useState('');
  const [newReleaseDate, setNewReleaseDate] = useState('');
  const [newSlugOverride, setNewSlugOverride] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    adminMe()
      .then((s) => setSession(s))
      .finally(() => setCheckingAuth(false));
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!session) return;
    setLoadingDash(true);
    try {
      const data = await fetchAdminDashboard(statusFilter || undefined, searchQuery || undefined);
      setDashboard(data);
    } finally {
      setLoadingDash(false);
    }
  }, [session, statusFilter, searchQuery]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginPending(true);
    try {
      const s = await adminLogin(username, password);
      setSession(s);
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoginPending(false);
    }
  };

  const handleLogout = async () => {
    if (!session) return;
    await adminLogout(session.csrf_token);
    setSession(null);
    setDashboard(null);
    setEditingGame(null);
  };

  const openMediaManager = async (gameId: number) => {
    setMediaMsg(null);
    const detail = await fetchAdminGameDetail(gameId);
    setEditingGame(detail);
  };

  const handleAddVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !editingGame || !videoUrl.trim()) return;
    setMediaMsg(null);
    try {
      await addExternalMedia(editingGame.summary.id, videoUrl.trim(), videoTitle.trim(), session.csrf_token);
      setVideoUrl('');
      setVideoTitle('');
      const refreshed = await fetchAdminGameDetail(editingGame.summary.id);
      setEditingGame(refreshed);
      setMediaMsg('Video added to archive.');
    } catch (err) {
      setMediaMsg(err instanceof Error ? err.message : 'Failed to add video');
    }
  };

  const handleUploadImage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session || !editingGame || !shotFile) return;
    setMediaMsg(null);
    try {
      await uploadImageMedia(editingGame.summary.id, shotFile, shotTitle.trim(), session.csrf_token);
      setShotFile(null);
      setShotTitle('');
      const refreshed = await fetchAdminGameDetail(editingGame.summary.id);
      setEditingGame(refreshed);
      setMediaMsg('Screenshot uploaded.');
    } catch (err) {
      setMediaMsg(err instanceof Error ? err.message : 'Failed to upload screenshot');
    }
  };

  if (checkingAuth) {
    return (
      <div className="mx-auto max-w-md py-16">
        <div className="h-64 animate-pulse rounded-3xl border border-[#292930] bg-[#131317]" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md py-10">
        <div className="rounded-3xl border border-[#292930] bg-[#131317] p-8 shadow-2xl">
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#292930] bg-[#1b1b21] text-[#38bdf8]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-display text-center text-2xl font-bold text-white">
            PhonePro Admin Console
          </h1>
          <p className="mt-1.5 text-center text-sm text-slate-400">
            Sign in to manage the PlayStation Game Archive
          </p>

          {loginError && (
            <div className="mt-5 rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs font-medium text-rose-200">
              {loginError}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-6 space-y-4">
            <div>
              <label htmlFor="admin-user" className="block text-xs font-semibold text-slate-300 mb-1.5">
                Username
              </label>
              <input
                id="admin-user"
                type="text"
                required
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-[#292930] bg-[#0a0a0c] px-3.5 py-2.5 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-pass" className="block text-xs font-semibold text-slate-300 mb-1.5">
                Password
              </label>
              <input
                id="admin-pass"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#292930] bg-[#0a0a0c] px-3.5 py-2.5 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loginPending}
              className="w-full rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-zinc-950 hover:bg-white transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loginPending ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8" dir="ltr">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#292930] pb-5">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#38bdf8]">
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{session.role}</span>
          </div>
          <h1 className="mt-1 font-display text-3xl font-bold text-white">
            Archive Management
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
            className="rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-bold text-zinc-950 hover:bg-white cursor-pointer"
          >
            + New Game
          </button>
          <span className="rounded-xl border border-[#292930] bg-[#131317] px-3.5 py-2 text-xs font-semibold text-slate-300">
            {session.username}
          </span>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#292930] bg-[#1b1b21] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-rose-400/50 hover:text-white cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Logout</span>
          </button>
        </div>
      </div>

      {dashboard && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { label: 'Total Games', val: dashboard.stats.total_games },
            { label: 'Published', val: dashboard.stats.published_games },
            { label: 'Drafts', val: dashboard.stats.draft_games },
            { label: 'Archived', val: dashboard.stats.archived_games },
            { label: 'Total Likes', val: dashboard.stats.total_likes },
            { label: 'Categories', val: dashboard.stats.active_categories },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl border border-[#292930] bg-[#131317] p-4"
            >
              <div className="font-display text-2xl font-bold text-white tabular-nums">
                {stat.val}
              </div>
              <div className="mt-0.5 text-xs text-slate-400">{stat.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#292930] bg-[#131317] p-4">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by title or slug..."
            className="w-full rounded-xl border border-[#292930] bg-[#0a0a0c] py-2 ps-9 pe-3 text-sm text-white focus:border-[#38bdf8] focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-xl border border-[#292930] bg-[#0a0a0c] px-3 py-2 text-xs font-semibold text-slate-200 focus:border-[#38bdf8] focus:outline-none"
        >
          <option value="">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {/* Games Table */}
      <div className="overflow-x-auto rounded-2xl border border-[#292930] bg-[#131317]">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#292930] bg-[#1b1b21] text-xs uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Featured</th>
              <th className="px-4 py-3">Likes</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#292930]">
            {loadingDash ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                  Loading archive entries...
                </td>
              </tr>
            ) : (
              dashboard?.games.map((g) => (
                <tr key={g.id} className="hover:bg-[#1b1b21]/60">
                  <td className="px-4 py-3 font-semibold text-white">{g.title}</td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{g.slug}</td>
                  <td className="px-4 py-3">
                    <select
                      value={g.status}
                      onChange={async (e) => {
                        await updateGameStatus(g.id, e.target.value, session.csrf_token);
                        await loadDashboard();
                      }}
                      className="rounded-lg border border-[#292930] bg-[#0a0a0c] px-2.5 py-1 text-xs font-semibold text-slate-200"
                    >
                      <option value="published">published</option>
                      <option value="draft">draft</option>
                      <option value="archived">archived</option>
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleGameFeatured(g.id, session.csrf_token);
                        await loadDashboard();
                      }}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                        g.is_featured
                          ? 'border-[#38bdf8]/50 bg-[#38bdf8]/15 text-[#38bdf8]'
                          : 'border-[#292930] bg-[#0a0a0c] text-slate-400'
                      }`}
                    >
                      <Star className={`h-3 w-3 ${g.is_featured ? 'fill-[#38bdf8]' : ''}`} />
                      <span>{g.is_featured ? 'Yes' : 'No'}</span>
                    </button>
                  </td>
                  <td className="px-4 py-3 tabular-nums text-slate-300">{g.like_count}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void openMediaManager(g.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#292930] bg-[#1b1b21] px-2.5 py-1 text-xs font-semibold text-slate-200 hover:border-[#38bdf8] cursor-pointer"
                      >
                        <Film className="h-3.5 w-3.5" />
                        <span>Media</span>
                      </button>
                      {session.is_super_admin && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!confirm(`Delete ${g.title}?`)) return;
                            await deleteAdminGame(g.id, session.csrf_token);
                            await loadDashboard();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-950/30 px-2.5 py-1 text-xs font-semibold text-rose-300 hover:bg-rose-900/50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Create Game Modal (auto-slug from English title) */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070c]/90 p-4 backdrop-blur-md"
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCreateError(null);
              try {
                await createAdminGame(
                  {
                    slug: newSlugOverride.trim() || undefined,
                    title_en: newTitleEn,
                    description_en: newDescEn,
                    title_fa: newTitleFa,
                    description_fa: newDescFa,
                    release_date: newReleaseDate || undefined,
                    status: 'draft',
                    platform_ids: [2],
                  },
                  session.csrf_token,
                );
                setCreateOpen(false);
                setNewTitleEn('');
                setNewDescEn('');
                setNewTitleFa('');
                setNewDescFa('');
                setNewReleaseDate('');
                setNewSlugOverride('');
                await loadDashboard();
              } catch (err) {
                setCreateError(err instanceof Error ? err.message : 'Failed to create game');
              }
            }}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-[#292930] bg-[#131317] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#292930] pb-3">
              <h2 className="font-display text-lg font-bold text-white">New Archive Entry</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#292930] bg-[#1b1b21] text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {createError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                {createError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">English Title</label>
              <input
                type="text"
                required
                value={newTitleEn}
                onChange={(e) => setNewTitleEn(e.target.value)}
                placeholder="e.g. Death Stranding 2: On the Beach"
                className="w-full rounded-xl border border-[#292930] bg-[#0a0a0c] px-3 py-2 text-sm text-white"
              />
              <div className="mt-1 text-[11px] text-slate-400">
                Auto Slug:{' '}
                <code className="text-[#38bdf8]">
                  {newSlugOverride.trim() || slugifyFromTitle(newTitleEn) || '—'}
                </code>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Custom Slug (optional)
              </label>
              <input
                type="text"
                value={newSlugOverride}
                onChange={(e) => setNewSlugOverride(e.target.value)}
                placeholder="Leave empty to auto-generate from English title"
                className="w-full rounded-xl border border-[#292930] bg-[#0a0a0c] px-3 py-2 text-xs font-mono text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">English Description</label>
              <textarea
                rows={2}
                value={newDescEn}
                onChange={(e) => setNewDescEn(e.target.value)}
                className="w-full rounded-xl border border-[#292930] bg-[#0a0a0c] px-3 py-2 text-xs text-white"
              />
            </div>

            <div dir="rtl">
              <label className="block text-xs font-semibold text-slate-300 mb-1">عنوان فارسی</label>
              <input
                type="text"
                required
                value={newTitleFa}
                onChange={(e) => setNewTitleFa(e.target.value)}
                className="w-full rounded-xl border border-[#292930] bg-[#0a0a0c] px-3 py-2 text-sm text-white"
              />
            </div>

            <div dir="rtl">
              <label className="block text-xs font-semibold text-slate-300 mb-1">توضیحات فارسی</label>
              <textarea
                rows={2}
                required
                value={newDescFa}
                onChange={(e) => setNewDescFa(e.target.value)}
                className="w-full rounded-xl border border-[#292930] bg-[#0a0a0c] px-3 py-2 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">Release Date</label>
              <input
                type="date"
                value={newReleaseDate}
                onChange={(e) => setNewReleaseDate(e.target.value)}
                className="w-full rounded-xl border border-[#292930] bg-[#0a0a0c] px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-zinc-950 hover:bg-white cursor-pointer"
            >
              Create Draft Entry
            </button>
          </form>
        </div>
      )}

      {/* Media Manager Modal */}
      {editingGame && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#05070c]/90 p-4 backdrop-blur-md"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-[#292930] bg-[#131317] p-6 space-y-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#292930] pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  Media Archive — {editingGame.title_en || editingGame.summary.title}
                </h2>
                <p className="text-xs text-slate-400">
                  {editingGame.images.length} screenshots &bull; {editingGame.videos.length} videos
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingGame(null)}
                aria-label="Close media manager"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-[#292930] bg-[#1b1b21] text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {mediaMsg && (
              <div className="rounded-xl border border-[#38bdf8]/40 bg-[#38bdf8]/10 px-4 py-2.5 text-xs font-semibold text-[#7dd3fc]">
                {mediaMsg}
              </div>
            )}

            {/* Existing Media List */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {editingGame.images.map((img) => (
                <div
                  key={img.id}
                  className="flex items-center gap-3 rounded-xl border border-[#292930] bg-[#0a0a0c] p-2.5"
                >
                  {img.file_path && (
                    <img
                      src={`/media/${img.file_path}`}
                      alt={img.title}
                      className="h-14 w-24 rounded-lg object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">
                      {img.title || 'Screenshot'}
                    </div>
                    <div className="text-[11px] text-slate-400">Image</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAdminMedia(img.id, session.csrf_token);
                      setEditingGame(await fetchAdminGameDetail(editingGame.summary.id));
                    }}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {editingGame.videos.map((vid) => (
                <div
                  key={vid.id}
                  className="flex items-center gap-3 rounded-xl border border-[#292930] bg-[#0a0a0c] p-3"
                >
                  <Film className="h-5 w-5 shrink-0 text-[#38bdf8]" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">
                      {vid.title || 'Video'}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {vid.embed_provider || 'local'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteAdminMedia(vid.id, session.csrf_token);
                      setEditingGame(await fetchAdminGameDetail(editingGame.summary.id));
                    }}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Add Video & Upload Screenshot */}
            <div className="grid grid-cols-1 gap-4 border-t border-[#292930] pt-5 sm:grid-cols-2">
              <form onSubmit={handleAddVideo} className="space-y-3 rounded-2xl border border-[#292930] bg-[#0a0a0c] p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Add Trailer / Gameplay URL
                </h3>
                <input
                  type="url"
                  required
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                  className="w-full rounded-xl border border-[#292930] bg-[#131317] px-3 py-2 text-xs text-white"
                />
                <input
                  type="text"
                  required
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  placeholder="Title (include 'Trailer' for official trailer)"
                  className="w-full rounded-xl border border-[#292930] bg-[#131317] px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-slate-100 py-2 text-xs font-bold text-zinc-950 cursor-pointer"
                >
                  Add Video
                </button>
              </form>

              <form onSubmit={handleUploadImage} className="space-y-3 rounded-2xl border border-[#292930] bg-[#0a0a0c] p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Upload Screenshot
                </h3>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  required
                  onChange={(e) => setShotFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-300"
                />
                <input
                  type="text"
                  value={shotTitle}
                  onChange={(e) => setShotTitle(e.target.value)}
                  placeholder="Screenshot title"
                  className="w-full rounded-xl border border-[#292930] bg-[#131317] px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2 text-xs font-bold text-zinc-950 cursor-pointer"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  <span>Upload Image</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
