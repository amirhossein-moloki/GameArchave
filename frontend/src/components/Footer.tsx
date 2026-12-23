import { Link } from 'react-router-dom';
import { Globe } from 'lucide-react';
import { copy } from '@/lib/i18n';
import type { Lang } from '@/types/game';

interface FooterProps {
  lang: Lang;
  onToggleLang: () => void;
}

export function Footer({ lang, onToggleLang }: FooterProps) {
  const t = copy[lang];
  const wordmark = t.brand.toUpperCase();

  const columns = [
    {
      heading: lang === 'fa' ? 'آرشیو' : 'Archive',
      links: [
        { to: '/', label: t.navHome },
        { to: '/games', label: t.navGames },
        { to: '/games?featured=1', label: t.featuredTitle },
        { to: '/favorites', label: t.navFavorites },
      ],
    },
    {
      heading: lang === 'fa' ? 'پلتفرم‌ها' : 'Platforms',
      links: [
        { to: '/games?platform=ps5', label: 'PlayStation 5' },
        { to: '/games?platform=ps4', label: 'PlayStation 4' },
      ],
    },
    {
      heading: lang === 'fa' ? 'سیستم' : 'System',
      links: [
        { to: '/admin', label: lang === 'fa' ? 'پنل مدیریت' : 'Admin Console' },
      ],
    },
  ];

  return (
    <footer
      data-footer-variant="wordmark-monument"
      className="mt-20 overflow-hidden border-t border-[#292930] bg-[#070709] pt-14 pb-8"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Top row: minimal summary + pill CTA left, structured index columns right */}
        <div className="grid grid-cols-1 gap-10 pb-14 md:grid-cols-12">
          <div className="space-y-5 md:col-span-5">
            <p className="max-w-sm text-sm leading-relaxed text-slate-400">
              {t.footerNote}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/games"
                className="inline-flex rounded-full border border-[#38bdf8] px-5 py-2 text-xs font-bold uppercase tracking-wider text-[#38bdf8] transition-colors hover:bg-[#38bdf8] hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
              >
                {t.navGames}
              </Link>
              <button
                type="button"
                onClick={onToggleLang}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#292930] bg-[#131317] px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/35 hover:text-white"
              >
                <Globe className="h-3.5 w-3.5 text-[#38bdf8]" aria-hidden="true" />
                <span>{t.switchLang}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
            {columns.map((col) => (
              <div key={col.heading} className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
                  {col.heading}
                </p>
                <ul className="space-y-2.5">
                  {col.links.map((l) => (
                    <li key={`${col.heading}-${l.to}`}>
                      <Link
                        to={l.to}
                        className="text-xs font-medium uppercase tracking-wider text-slate-200 transition-colors hover:text-[#38bdf8] focus-visible:outline-2 focus-visible:outline-[#38bdf8]"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Monumental edge-to-edge display wordmark (Atorie principle, length-scaled so it never clips) */}
        <div className="border-t border-[#292930] pt-6">
          <p
            aria-hidden="true"
            style={{
              fontSize: `clamp(2.4rem, ${Math.min(13, Math.max(6, 118 / Math.max(wordmark.length, 1))).toFixed(2)}vw, ${Math.min(11, Math.max(4.5, 110 / Math.max(wordmark.length, 1))).toFixed(2)}rem)`,
            }}
            className="font-display select-none whitespace-nowrap font-bold uppercase leading-[0.86] tracking-[-0.04em] text-white/95"
          >
            {wordmark}
          </p>
          <div className="mt-5 flex flex-col justify-between gap-2 text-[11px] uppercase tracking-[0.14em] text-slate-500 sm:flex-row">
            <span>{t.brandSub}</span>
            <span>{t.footerNote}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
