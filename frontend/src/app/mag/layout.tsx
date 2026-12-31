import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BlogFooter } from "@/components/blog/blog-footer";
import { BlogHeader } from "@/components/blog/blog-header";
import { absoluteUrl, BRAND } from "@/lib/seo";

export const metadata: Metadata = {
  title: {
    default: `مجله ${BRAND.nameFa} (${BRAND.nameEn}) — اخبار، بررسی و راهنمای بازی‌های PlayStation`,
    template: `%s | مجله ${BRAND.nameFa} (${BRAND.nameEn})`,
  },
  description:
    `آخرین اخبار، بررسی‌های تخصصی بازی‌های PS4 و PS5، راهنمای خرید و مقالات تحلیلی دنیای گیم در مجله ${BRAND.nameFa} (${BRAND.nameEn}).`,
  alternates: {
    canonical: "/mag",
    types: {
      "application/rss+xml": "/mag/feed.xml",
    },
  },
  openGraph: {
    type: "website",
    locale: "fa_IR",
    url: absoluteUrl("/mag"),
    siteName: `مجله ${BRAND.nameFa} (${BRAND.nameEn})`,
    title: `مجله ${BRAND.nameFa} — اخبار، بررسی و راهنمای بازی‌های PlayStation`,
    description:
      `آخرین اخبار، بررسی‌های تخصصی بازی‌های PS4 و PS5 و راهنمای خرید در مجله ${BRAND.nameFa}.`,
  },
  twitter: {
    card: "summary_large_image",
    title: `مجله ${BRAND.nameFa} (${BRAND.nameEn})`,
    description:
      `آخرین اخبار، بررسی‌های تخصصی بازی‌های PS4 و PS5 و راهنمای خرید در مجله ${BRAND.nameFa}.`,
  },
};

export default function MagLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <BlogHeader />
      <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>
      <BlogFooter />
    </div>
  );
}
