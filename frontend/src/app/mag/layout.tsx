import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BlogFooter } from "@/components/blog/blog-footer";
import { BlogHeader } from "@/components/blog/blog-header";

export const metadata: Metadata = {
  title: {
    default: "مجله گیم‌رک — اخبار، بررسی و راهنمای بازی‌های PlayStation",
    template: "%s | مجله گیم‌رک",
  },
  description:
    "آخرین اخبار، بررسی‌های تخصصی بازی‌های PS4 و PS5، راهنمای خرید و مقالات تحلیلی دنیای گیم در مجله گیم‌رک.",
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
