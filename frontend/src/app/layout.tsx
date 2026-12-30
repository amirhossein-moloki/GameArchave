import type { Metadata } from "next";
import { Lalezar, Vazirmatn } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import "./globals.css";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-vazirmatn",
  display: "swap",
});

const lalezar = Lalezar({
  subsets: ["arabic", "latin"],
  weight: ["400"],
  variable: "--font-lalezar",
  display: "swap",
});

export const metadata: Metadata = {
  title: "گیم‌لند — کاتالوگ آنلاین اختصاصی برای فروشگاه بازی شما",
  description:
    "ویترین دیجیتال بازی‌های PS4 و PS5 برای فروشگاه‌های بازی؛ معرفی حرفه‌ای، فیلتر سریع و لیست آماده برای نصب مشتری.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="fa"
      dir="rtl"
      className={`dark ${vazirmatn.variable} ${lalezar.variable}`}
    >
      <body className="min-h-screen bg-background text-on-background font-sans antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
