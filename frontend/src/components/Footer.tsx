import { Link } from 'react-router-dom';
import { Gamepad2 } from 'lucide-react';
import { copy } from '@/lib/i18n';
import type { Lang } from '@/types/game';

interface FooterProps {
  lang: Lang;
  onToggleLang: () => void;
}

export function Footer({ lang, onToggleLang }: FooterProps) {
  const t = copy[lang];
  return (
    <footer className="mt-16 border-t border-slate-400/15 bg-[#040711] py-8">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
        <div className="flex items-center gap-2.5 text-slate-300">
          <Gamepad2 className="h-5 w-5 text-sky-400" aria-hidden="true" />
          <span className="font-display font-bold text-white">{t.brand}</span>
          <span className="text-xs text-slate-400">&bull; {t.footerNote}</span>
        </div>
        <div className="flex items-center gap-4 text-sm text-slate-400">
          <Link to="/" className="hover:text-white transition-colors">
            {t.navHome}
          </Link>
          <Link to="/games" className="hover:text-white transition-colors">
            {t.navGames}
          </Link>
          <Link to="/favorites" className="hover:text-white transition-colors">
            {t.navFavorites}
          </Link>
          <button
            type="button"
            onClick={onToggleLang}
            className="text-sky-400 hover:text-sky-300 cursor-pointer"
          >
            {t.switchLang}
          </button>
        </div>
      </div>
    </footer>
  );
}
