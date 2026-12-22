import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Gamepad2, Globe, Heart, Menu, Search, Shield, X } from 'lucide-react';
import { copy } from '@/lib/i18n';
import type { Lang } from '@/types/game';

interface NavbarProps {
  lang: Lang;
  onToggleLang: () => void;
}

export function Navbar({ lang, onToggleLang }: NavbarProps) {
  const t = copy[lang];
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setMobileOpen(false);
    navigate(trimmed ? `/games?q=${encodeURIComponent(trimmed)}` : '/games');
  };

  const isPs5Active = location.pathname === '/games' && location.search.includes('platform=ps5');
  const isPs4Active = location.pathname === '/games' && location.search.includes('platform=ps4');
  const isAllGamesActive = location.pathname === '/games' && !isPs5Active && !isPs4Active;

  const itemClass = (active: boolean) =>
    `relative flex h-[72px] items-center px-3 text-sm font-semibold transition-colors whitespace-nowrap ${
      active
        ? 'text-white after:absolute after:inset-x-2 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[#38bdf8]'
        : 'text-slate-400 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-[#292930] bg-[#0a0a0c]/92 backdrop-blur-xl">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Start: Brand + Primary Epic/Steam-style inline navigation */}
        <div className="flex items-center gap-5 min-w-0">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-white shrink-0 group"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-zinc-950 shadow-sm transition-transform group-hover:scale-105">
              <Gamepad2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="flex items-baseline gap-2">
              <span className="font-display text-lg font-bold tracking-tight text-white">
                {t.brand}
              </span>
              <span className="hidden sm:inline text-[11px] font-bold uppercase tracking-widest text-slate-400">
                {t.brandSub}
              </span>
            </span>
          </Link>

          <span className="hidden lg:block h-5 w-px bg-[#292930]" aria-hidden="true" />

          <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
            <NavLink to="/" end className={({ isActive }) => itemClass(isActive)}>
              {t.navHome}
            </NavLink>
            <Link to="/games" className={itemClass(isAllGamesActive)}>
              {t.navGames}
            </Link>
            <Link to="/games?platform=ps5" className={itemClass(isPs5Active)}>
              PS5
            </Link>
            <Link to="/games?platform=ps4" className={itemClass(isPs4Active)}>
              PS4
            </Link>
            <NavLink to="/favorites" className={({ isActive }) => itemClass(isActive)}>
              <span className="inline-flex items-center gap-1.5">
                <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                {t.navFavorites}
              </span>
            </NavLink>
          </nav>
        </div>

        {/* End: Search Pill + Language Switch + Admin Console */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <form onSubmit={handleSearch} className="relative">
            <Search
              className="pointer-events-none absolute inset-y-0 start-3.5 my-auto h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.heroSearchPlaceholder}
              aria-label={t.heroSearchPlaceholder}
              className="w-60 xl:w-72 rounded-full border border-[#292930] bg-[#131317] py-2 ps-10 pe-4 text-xs font-medium text-white placeholder:text-slate-400 focus:border-[#38bdf8] focus:bg-[#1b1b21] focus:outline-none transition-colors"
            />
          </form>

          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#292930] bg-[#131317] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-white/35 hover:bg-[#1b1b21] hover:text-white transition-colors cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            <span>{t.switchLang}</span>
          </button>

          <Link
            to="/admin"
            title="Admin Console"
            aria-label="Admin Console"
            className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors ${
              location.pathname.startsWith('/admin')
                ? 'border-[#38bdf8] bg-[#38bdf8]/15 text-[#38bdf8]'
                : 'border-[#292930] bg-[#131317] text-slate-400 hover:border-white/35 hover:text-white'
            }`}
          >
            <Shield className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {/* Mobile Controls */}
        <div className="flex lg:hidden items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="md:hidden inline-flex items-center gap-1 rounded-full border border-[#292930] bg-[#131317] px-3 py-1.5 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            {t.switchLang}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle Menu"
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#292930] bg-[#131317] text-slate-100 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#292930] bg-[#131317] px-4 py-4 space-y-3">
          <form onSubmit={handleSearch} className="relative md:hidden">
            <Search
              className="pointer-events-none absolute inset-y-0 start-3.5 my-auto h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.heroSearchPlaceholder}
              className="w-full rounded-full border border-[#292930] bg-[#0a0a0c] py-2 ps-10 pe-4 text-sm text-white placeholder:text-slate-400 focus:border-[#38bdf8] focus:outline-none"
            />
          </form>
          <div className="flex flex-col gap-1">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-[#1b1b21]"
            >
              {t.navHome}
            </Link>
            <Link
              to="/games"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-[#1b1b21]"
            >
              {t.navGames}
            </Link>
            <Link
              to="/games?platform=ps5"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-[#1b1b21]"
            >
              PlayStation 5
            </Link>
            <Link
              to="/games?platform=ps4"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-[#1b1b21]"
            >
              PlayStation 4
            </Link>
            <Link
              to="/favorites"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-200 hover:bg-[#1b1b21]"
            >
              {t.navFavorites}
            </Link>
            <Link
              to="/admin"
              onClick={() => setMobileOpen(false)}
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-[#38bdf8] hover:bg-[#1b1b21]"
            >
              Admin Console
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
