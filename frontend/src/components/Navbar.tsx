import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Gamepad2, Heart, Menu, Search, X } from 'lucide-react';
import { copy } from '@/lib/i18n';
import type { Lang } from '@/types/game';

interface NavbarProps {
  lang: Lang;
  onToggleLang: () => void;
}

export function Navbar({ lang, onToggleLang }: NavbarProps) {
  const t = copy[lang];
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setMobileOpen(false);
    navigate(trimmed ? `/games?q=${encodeURIComponent(trimmed)}` : '/games');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      isActive
        ? 'bg-white/10 text-white border border-white/25'
        : 'text-zinc-300 hover:text-white hover:bg-white/5'
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-zinc-400/15 bg-[#09090b]/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-white shrink-0 group"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-zinc-100 to-zinc-300 text-zinc-950 shadow-[0_0_20px_rgba(255,255,255,0.14)] transition-transform group-hover:scale-105">
            <Gamepad2 className="h-5 w-5 text-zinc-950" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-base font-bold tracking-tight">
              {t.brand}
            </span>
            <span className="text-[11px] font-medium text-zinc-400">
              {t.brandSub}
            </span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
          <NavLink to="/" end className={navLinkClass}>
            {t.navHome}
          </NavLink>
          <NavLink to="/games" className={navLinkClass}>
            {t.navGames}
          </NavLink>
          <NavLink to="/favorites" className={navLinkClass}>
            <span className="inline-flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
              {t.navFavorites}
            </span>
          </NavLink>
        </nav>

        <div className="hidden md:flex items-center gap-2.5">
          <form onSubmit={handleSearch} className="relative">
            <Search
              className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.heroSearchPlaceholder}
              aria-label={t.heroSearchPlaceholder}
              className="w-56 lg:w-64 rounded-xl border border-zinc-400/20 bg-zinc-900/80 py-1.5 ps-9 pe-3 text-sm text-white placeholder:text-zinc-400 focus:border-sky-400/70 focus:outline-none transition-colors"
            />
          </form>

          <button
            type="button"
            onClick={onToggleLang}
            className="rounded-xl border border-zinc-400/25 bg-zinc-900/90 px-3 py-1.5 text-xs font-semibold text-zinc-100 hover:border-white/40 hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            {t.switchLang}
          </button>
        </div>

        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="rounded-lg border border-zinc-400/25 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-100 cursor-pointer"
          >
            {t.switchLang}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle Menu"
            aria-expanded={mobileOpen}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-400/20 bg-zinc-900 text-zinc-100 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-zinc-400/15 bg-[#0f0f12] px-4 py-4 space-y-3">
          <form onSubmit={handleSearch} className="relative">
            <Search
              className="pointer-events-none absolute inset-y-0 start-3 my-auto h-4 w-4 text-zinc-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.heroSearchPlaceholder}
              className="w-full rounded-xl border border-zinc-400/20 bg-zinc-900 py-2 ps-9 pe-3 text-sm text-white placeholder:text-zinc-400 focus:border-sky-400 focus:outline-none"
            />
          </form>
          <div className="flex flex-col gap-1">
            <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
              {t.navHome}
            </NavLink>
            <NavLink to="/games" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              {t.navGames}
            </NavLink>
            <NavLink to="/favorites" className={navLinkClass} onClick={() => setMobileOpen(false)}>
              {t.navFavorites}
            </NavLink>
          </div>
        </div>
      )}
    </header>
  );
}
