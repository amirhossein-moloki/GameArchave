"use client";

import { Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { BrandLogo } from "@/components/ui/brand-logo";

const NAV_LINKS = [
  { href: "/mag", label: "صفحه اصلی مجله" },
  { href: "/mag/series", label: "مجموعه‌ها" },
  { href: "/mag/podcasts", label: "پادکست‌ها" },
  { href: "/mag/gallery", label: "گالری" },
];

export function BlogHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) return;
    setMobileOpen(false);
    router.push(`/mag/search?q=${encodeURIComponent(cleaned)}`);
  }

  return (
    <header className="sticky top-0 z-40 bg-surface-low/95 backdrop-blur-md border-b border-outline-variant">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6 min-w-0">
          <Link href="/mag" className="shrink-0">
            <BrandLogo subtitle="مجله و وبلاگ بازی" compact />
          </Link>

          <nav className="hidden md:flex items-center gap-1" aria-label="منوی مجله">
            {NAV_LINKS.map((item) => {
              const active =
                item.href === "/mag"
                  ? pathname === "/mag"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-3 py-1.5 rounded text-xs font-bold transition-colors whitespace-nowrap ${
                    active
                      ? "bg-surface-container text-accent"
                      : "text-on-surface-variant hover:text-on-surface hover:bg-surface-container/60"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <form onSubmit={handleSearch} className="hidden sm:flex items-center relative">
            <Search className="h-3.5 w-3.5 text-outline absolute right-3 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جست‌وجوی مقاله..."
              className="h-9 w-44 lg:w-56 rounded bg-surface-lowest border border-outline-variant pr-8 pl-3 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:border-accent transition-colors"
            />
          </form>

          <Link
            href="/"
            className="hidden sm:inline-flex items-center h-9 px-3.5 rounded bg-surface-container border border-outline-variant text-xs font-bold text-on-surface hover:border-accent hover:text-accent transition-colors whitespace-nowrap"
          >
            پلتفرم گیم‌رک
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? "بستن منو" : "باز کردن منو"}
            className="md:hidden h-9 w-9 rounded bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface cursor-pointer"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen ? (
        <div className="md:hidden border-t border-outline-variant bg-surface-low px-4 py-4 flex flex-col gap-3">
          <form onSubmit={handleSearch} className="flex items-center relative">
            <Search className="h-3.5 w-3.5 text-outline absolute right-3 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جست‌وجو در مقالات..."
              className="h-10 w-full rounded bg-surface-lowest border border-outline-variant pr-9 pl-3 text-xs text-on-surface placeholder:text-outline focus:outline-none focus:border-accent"
            />
          </form>
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded text-sm font-semibold text-on-surface hover:bg-surface-container"
              >
                {item.label}
              </Link>
            ))}
            <Link
              href="/"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded text-sm font-semibold text-accent hover:bg-surface-container"
            >
              بازگشت به پلتفرم گیم‌رک
            </Link>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
