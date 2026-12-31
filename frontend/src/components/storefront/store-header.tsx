"use client";

import { useQuery } from "@tanstack/react-query";
import { Bookmark, Gamepad2, Menu, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { formatNumber, mediaUrl } from "@/lib/format";
import type { GameSummary, StoreInfoResponse } from "@/lib/types";

interface StoreHeaderProps {
  store: StoreInfoResponse;
}

export function StoreHeader({ store }: StoreHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const logoSrc = mediaUrl(store.logo_path);

  const [searchValue, setSearchValue] = useState(searchParams.get("q") ?? "");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  useEffect(() => {
    setSearchValue(searchParams.get("q") ?? "");
  }, [searchParams]);

  // Ensure the browser receives phonepro_csrf cookie for guest like/unlike requests
  useEffect(() => {
    void apiFetch<StoreInfoResponse>(`/api/stores/${store.slug}/info`, {
      csrf: "none",
    }).catch(() => undefined);
  }, [store.slug]);

  const { data: favorites = [] } = useQuery({
    queryKey: ["store-favorites", store.slug],
    queryFn: () =>
      apiFetch<GameSummary[]>(`/api/stores/${store.slug}/favorites`, {
        csrf: "none",
      }),
    retry: 0,
  });

  const isHome = pathname === `/${store.slug}`;
  const isPs5Filter = isHome && searchParams.get("platform") === "ps5";
  const isCompany = pathname.includes("/companies");
  const isGame = pathname.includes("/games/");

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchValue.trim();
    setMobileMenuOpen(false);
    router.push(`/${store.slug}${q ? `?q=${encodeURIComponent(q)}` : "#catalog"}`);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-outline-variant bg-surface-low">
      <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Right: Brand + Nav Tabs */}
        <div className="flex items-center gap-6 min-w-0">
          <Link
            href={`/${store.slug}`}
            className="inline-flex items-center gap-2.5 shrink-0"
          >
            {logoSrc ? (
              <img
                src={logoSrc}
                alt={store.name_fa}
                className="h-9 w-9 rounded object-cover border border-outline-variant bg-surface-container shrink-0"
              />
            ) : (
              <span
                className="inline-flex h-9 w-9 items-center justify-center rounded text-white shrink-0 border border-accent/40"
                style={{ backgroundColor: "var(--store-primary, #0068cc)" }}
              >
                <Gamepad2 className="h-5 w-5" />
              </span>
            )}
            <span className="flex flex-col leading-none">
              <span className="font-display text-lg text-on-surface whitespace-nowrap">
                {store.name_fa}
              </span>
              <span className="text-[10px] font-medium text-on-surface-variant mt-0.5 whitespace-nowrap">
                ویترین PS4 و PS5
              </span>
            </span>
          </Link>

          <nav className="hidden lg:flex items-center gap-5 h-16 text-xs font-semibold">
            <Link
              href={`/${store.slug}`}
              className={`h-full inline-flex items-center border-b-2 transition-colors ${
                isHome && !isPs5Filter
                  ? "border-accent text-on-surface"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              ویترین اصلی
            </Link>
            <Link
              href={`/${store.slug}?platform=ps5#catalog`}
              className={`h-full inline-flex items-center border-b-2 transition-colors ${
                isPs5Filter
                  ? "border-accent text-on-surface"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              انحصاری‌های PS5
            </Link>
            <Link
              href={`/${store.slug}/companies`}
              className={`h-full inline-flex items-center border-b-2 transition-colors ${
                isCompany
                  ? "border-accent text-on-surface"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              کمپانی‌های بازی
            </Link>
            <Link
              href={`/${store.slug}#catalog`}
              className={`h-full inline-flex items-center border-b-2 transition-colors ${
                isGame
                  ? "border-accent text-on-surface"
                  : "border-transparent text-on-surface-variant hover:text-on-surface"
              }`}
            >
              کاتالوگ بازی‌ها
            </Link>
          </nav>
        </div>

        {/* Center: Search bar */}
        <form
          onSubmit={handleSearchSubmit}
          className="hidden md:flex relative flex-1 max-w-md"
        >
          <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-outline" />
          <input
            type="search"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="جستجوی نام بازی یا ژانر..."
            className="h-9 w-full rounded bg-surface-container pr-9 pl-3 text-xs text-on-surface placeholder:text-outline border border-outline-variant focus:outline-none focus:border-accent"
          />
        </form>

        {/* Left: Mobile menu toggle + Cyan "لیست من" Button matching Stitch _2 */}
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href={`/${store.slug}/list`}
            className="shrink-0 inline-flex items-center gap-1.5 sm:gap-2 h-9 px-3 sm:px-3.5 rounded bg-accent hover:bg-[#49c8ff] text-on-primary text-xs font-extrabold transition-colors whitespace-nowrap"
          >
            <Bookmark className="h-3.5 w-3.5" />
            <span>لیست من</span>
            <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-on-primary text-white text-[10px] font-bold">
              {formatNumber(favorites.length)}
            </span>
          </Link>

          <button
            type="button"
            aria-label={mobileMenuOpen ? "بستن منو" : "باز کردن منو"}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded bg-surface-container border border-outline-variant text-on-surface hover:border-accent transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Always-visible compact search bar in header on mobile */}
      <div className="md:hidden border-t border-outline-variant/60 bg-surface-low px-4 py-2">
        <form onSubmit={handleSearchSubmit} className="relative">
          <Search className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-outline" />
          <input
            type="search"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="جستجوی نام بازی، ژانر یا استودیو..."
            className="h-9 w-full rounded bg-surface-container pr-9 pl-3 text-xs text-on-surface placeholder:text-outline border border-outline-variant focus:outline-none focus:border-accent"
          />
        </form>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileMenuOpen ? (
        <div className="lg:hidden border-t border-outline-variant bg-surface-low px-4 py-3 flex flex-col gap-3">
          <nav className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <Link
              href={`/${store.slug}`}
              onClick={() => setMobileMenuOpen(false)}
              className={`h-9 inline-flex items-center justify-center rounded border ${
                isHome && !isPs5Filter
                  ? "bg-accent text-on-primary border-accent"
                  : "bg-surface-container text-on-surface-variant border-outline-variant"
              }`}
            >
              ویترین اصلی
            </Link>
            <Link
              href={`/${store.slug}?platform=ps5#catalog`}
              onClick={() => setMobileMenuOpen(false)}
              className={`h-9 inline-flex items-center justify-center rounded border ${
                isPs5Filter
                  ? "bg-accent text-on-primary border-accent"
                  : "bg-surface-container text-on-surface-variant border-outline-variant"
              }`}
            >
              انحصاری‌های PS5
            </Link>
            <Link
              href={`/${store.slug}/companies`}
              onClick={() => setMobileMenuOpen(false)}
              className={`h-9 inline-flex items-center justify-center rounded border ${
                isCompany
                  ? "bg-accent text-on-primary border-accent"
                  : "bg-surface-container text-on-surface-variant border-outline-variant"
              }`}
            >
              کمپانی‌های بازی
            </Link>
            <Link
              href={`/${store.slug}#catalog`}
              onClick={() => setMobileMenuOpen(false)}
              className={`h-9 inline-flex items-center justify-center rounded border ${
                isGame
                  ? "bg-accent text-on-primary border-accent"
                  : "bg-surface-container text-on-surface-variant border-outline-variant"
              }`}
            >
              کاتالوگ بازی‌ها
            </Link>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
