import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { AdminPage } from '@/pages/AdminPage';
import { CatalogPage } from '@/pages/CatalogPage';
import { FavoritesPage } from '@/pages/FavoritesPage';
import { GameDetailPage } from '@/pages/GameDetailPage';
import { HomePage } from '@/pages/HomePage';
import type { Lang } from '@/types/game';

export default function App() {
  const [lang, setLang] = useState<Lang>('en');

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  }, [lang]);

  const toggleLang = () => setLang((prev) => (prev === 'en' ? 'fa' : 'en'));

  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <div className="min-h-screen flex flex-col">
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:start-3 focus:z-[100] focus:rounded-xl focus:bg-zinc-100 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-zinc-950"
          >
            Skip to content
          </a>
          <Navbar lang={lang} onToggleLang={toggleLang} />
          <main
            id="main-content"
            className="mx-auto w-full max-w-7xl flex-1 px-4 pt-24 pb-8 sm:px-6 lg:px-8"
          >
            <Routes>
              <Route path="/" element={<HomePage lang={lang} />} />
              <Route path="/games" element={<CatalogPage lang={lang} />} />
              <Route path="/games/:slug" element={<GameDetailPage lang={lang} />} />
              <Route path="/favorites" element={<FavoritesPage lang={lang} />} />
              <Route path="/admin" element={<AdminPage />} />
            </Routes>
          </main>
          <Footer lang={lang} onToggleLang={toggleLang} />
        </div>
      </BrowserRouter>
    </MotionConfig>
  );
}
