import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowRight, Search, Sparkles } from 'lucide-react';
import { copy } from '@/lib/i18n';
import type { Lang } from '@/types/game';

interface Ps5HeroProps {
  lang: Lang;
}

export function Ps5Hero({ lang }: Ps5HeroProps) {
  const t = copy[lang];
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/games?q=${encodeURIComponent(q)}` : '/games');
  };

  return (
    <section className="relative overflow-hidden rounded-3xl border border-zinc-400/15 bg-[#09090b] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
      {/* Mobile dedicated PS5 studio frame so console & typography never overlap on 375px */}
      <div className="relative aspect-[16/10] w-full overflow-hidden sm:hidden">
        <img
          src="/images/ps5-hero.jpg"
          alt="PlayStation 5 console and DualSense wireless controller in dark blue studio lighting"
          className="h-full w-full object-cover object-[76%_center]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-transparent to-transparent" />
      </div>

      {/* Desktop/Tablet full-bleed studio PS5 Key Art */}
      <div className="relative sm:min-h-[540px] lg:min-h-[580px] flex items-center">
        <img
          src="/images/ps5-hero.jpg"
          alt="PlayStation 5 console and DualSense wireless controller in dark studio lighting"
          className={`hidden sm:block absolute inset-0 h-full w-full object-cover object-[78%_center] lg:object-right ${
            lang === 'fa' ? '-scale-x-100' : ''
          }`}
        />

        {/* Controlled directional scrims preserving console clarity while ensuring >=4.5:1 text contrast */}
        <div
          className="hidden sm:block absolute inset-0 pointer-events-none"
          style={{
            background:
              lang === 'fa'
                ? 'linear-gradient(270deg, rgba(9,9,11,0.94) 0%, rgba(9,9,11,0.8) 44%, rgba(9,9,11,0.22) 82%, rgba(9,9,11,0.45) 100%)'
                : 'linear-gradient(90deg, rgba(9,9,11,0.94) 0%, rgba(9,9,11,0.8) 44%, rgba(9,9,11,0.22) 82%, rgba(9,9,11,0.45) 100%)',
          }}
        />
        <div className="hidden sm:block absolute inset-0 bg-gradient-to-t from-[#09090b] via-transparent to-transparent pointer-events-none" />

        {/* Subtle ambient studio blue glow */}
        <div className="studio-glow pointer-events-none absolute -bottom-24 end-12 h-72 w-72 rounded-full bg-white/10 blur-[96px]" />

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 w-full max-w-2xl px-6 py-12 sm:px-10 lg:px-14"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-zinc-200 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t.heroEyebrow}</span>
          </div>

          <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-white sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
            {t.heroTitle}
          </h1>

          <p className="mt-4 max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg">
            {t.heroSubtitle}
          </p>

          <form
            onSubmit={handleSearch}
            className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center max-w-xl rounded-2xl border border-zinc-400/20 bg-[#111114]/85 p-1.5 backdrop-blur-md"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute inset-y-0 start-3.5 my-auto h-4 w-4 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.heroSearchPlaceholder}
                aria-label={t.heroSearchPlaceholder}
                className="w-full rounded-xl bg-transparent py-2.5 ps-10 pe-3 text-sm text-white placeholder:text-zinc-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-zinc-100 text-zinc-950 hover:bg-white px-5 py-2.5 text-sm font-semibold text-white shadow-[0_6px_22px_rgba(255,255,255,0.12)] hover:bg-white transition-colors cursor-pointer"
            >
              <span>{t.navGames}</span>
              <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              to="/games?platform=ps5"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-zinc-950 hover:bg-white transition-colors"
            >
              {t.heroCtaPrimary}
            </Link>
            <Link
              to="/games"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-400/25 bg-zinc-900/75 px-5 py-2.5 text-sm font-semibold text-zinc-100 hover:border-white/40 hover:bg-zinc-800/80 transition-colors"
            >
              {t.heroCtaSecondary}
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
