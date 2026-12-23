import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Globe, Search, Shield, X } from 'lucide-react';
import { copy } from '@/lib/i18n';
import type { Lang } from '@/types/game';

interface NavbarProps {
  lang: Lang;
  onToggleLang: () => void;
}

export function Navbar({ lang, onToggleLang }: NavbarProps) {
  const t = copy[lang];
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    setMenuOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setSearchOpen(false);
    setMenuOpen(false);
    navigate(trimmed ? `/games?q=${encodeURIComponent(trimmed)}` : '/games');
  };

  const primaryLinks = [
    { to: '/', label: t.navHome, index: '01' },
    { to: '/games', label: t.navGames, index: '02' },
    { to: '/games?platform=ps5', label: 'PlayStation 5', index: '03' },
    { to: '/games?platform=ps4', label: 'PlayStation 4', index: '04' },
    { to: '/favorites', label: t.navFavorites, index: '05' },
  ];

  const isActive = (to: string) => {
    if (to === '/') return location.pathname === '/';
    if (to.includes('?')) return `${location.pathname}${location.search}` === to;
    return location.pathname === to && !location.search;
  };

  return (
    <header
      data-header-variant="floating-pill-overlay"
      className={`fixed inset-x-0 top-0 z-50 transition-colors duration-200 motion-reduce:transition-none ${
        scrolled
          ? 'border-b border-[#292930] bg-[#0a0a0c]/90 backdrop-blur-xl'
          : 'bg-transparent'
      }`}
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        {/* Clean typographic wordmark */}
        <Link
          to="/"
          className="inline-flex h-10 items-center gap-2.5 text-white focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
        >
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-2.5 rounded-full bg-[#38bdf8]"
          />
          <span className="font-display text-lg font-bold tracking-[0.14em] uppercase sm:text-xl">
            {t.brand}
          </span>
        </Link>

        {/* Minimal floating pill cluster (Lusion-inspired system pattern) */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={t.heroSearchPlaceholder}
            aria-expanded={searchOpen}
            onClick={() => {
              setSearchOpen((v) => !v);
              setMenuOpen(false);
            }}
            className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#292930] bg-[#131317]/90 text-slate-200 backdrop-blur-md transition-colors hover:border-[#38bdf8] hover:text-white focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
          >
            {searchOpen ? <X className="h-4 w-4" /> : <Search className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            className="hidden h-10 cursor-pointer items-center gap-1.5 rounded-full border border-[#292930] bg-[#131317]/90 px-4 text-xs font-semibold text-slate-200 backdrop-blur-md transition-colors hover:border-[#38bdf8] hover:text-white focus-visible:outline-2 focus-visible:outline-[#38bdf8] sm:inline-flex"
          >
            <Globe className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
            <span>{t.switchLang}</span>
          </button>

          <Link
            to="/games"
            className="hidden h-10 items-center rounded-full bg-[#38bdf8] px-5 text-xs font-bold uppercase tracking-wider text-zinc-950 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8] md:inline-flex"
          >
            {t.navGames}
          </Link>

          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="floating-menu-cards"
            onClick={() => {
              setMenuOpen((v) => !v);
              setSearchOpen(false);
            }}
            className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[#292930] bg-slate-100 px-4 text-xs font-bold uppercase tracking-wider text-zinc-950 transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38bdf8]"
          >
            <span>{menuOpen ? (lang === 'fa' ? 'بستن' : 'Close') : (lang === 'fa' ? 'منو' : 'Menu')}</span>
            <span aria-hidden="true" className="text-[11px] leading-none">
              {menuOpen ? '×' : '••'}
            </span>
          </button>
        </div>
      </div>

      {/* Expandable clean search bar */}
      {searchOpen && (
        <div className="mx-auto flex max-w-7xl justify-end px-4 pb-5 sm:px-6 lg:px-8">
          <form
            onSubmit={handleSearch}
            className="flex w-full max-w-md items-center gap-2 rounded-2xl border border-[#292930] bg-[#131317] p-2 shadow-2xl"
          >
            <Search className="ms-2 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.heroSearchPlaceholder}
              aria-label={t.heroSearchPlaceholder}
              className="w-full bg-transparent px-2 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="shrink-0 cursor-pointer rounded-xl bg-[#38bdf8] px-4 py-2 text-xs font-bold text-zinc-950 hover:opacity-90"
            >
              {lang === 'fa' ? 'جستجو' : 'Go'}
            </button>
          </form>
        </div>
      )}

      {/* Multi-card floating navigation drawer */}
      {menuOpen && (
        <div
          id="floating-menu-cards"
          role="dialog"
          aria-label="Site navigation"
          className="fixed inset-x-0 top-20 z-50 mx-auto flex max-w-7xl justify-end px-4 pt-2 sm:px-6 lg:px-8 pointer-events-none"
        >
          <div className="w-full max-w-sm space-y-3 pointer-events-auto">
            <nav
              aria-label="Primary navigation"
              className="rounded-2xl border border-[#292930] bg-[#131317] p-3 shadow-2xl"
            >
              <ul className="space-y-1">
                {primaryLinks.map((item) => {
                  const active = isActive(item.to);
                  return (
                    <li key={item.to}>
                      <Link
                        to={item.to}
                        onClick={() => setMenuOpen(false)}
                        className={`flex items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                          active
                            ? 'bg-[#1b1b21] text-[#38bdf8]'
                            : 'text-slate-100 hover:bg-[#1b1b21]'
                        }`}
                      >
                        <span>{item.label}</span>
                        <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                          {item.index}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onToggleLang}
                className="flex cursor-pointer items-center justify-between rounded-2xl border border-[#292930] bg-[#131317] px-4 py-3.5 text-xs font-semibold text-slate-200 transition-colors hover:border-[#38bdf8] sm:hidden"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                  {t.switchLang}
                </span>
              </button>

              <Link
                to="/admin"
                onClick={() => setMenuOpen(false)}
                className="col-span-1 flex items-center justify-between rounded-2xl border border-[#292930] bg-[#0a0a0c] px-4 py-3.5 text-xs font-semibold text-slate-200 transition-colors hover:border-[#38bdf8] hover:text-white sm:col-span-2"
              >
                <span className="inline-flex items-center gap-2">
                  <Shield className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                  <span>{lang === 'fa' ? 'پنل مدیریت' : 'Admin Console'}</span>
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
