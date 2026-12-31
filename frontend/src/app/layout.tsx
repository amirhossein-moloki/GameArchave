import type { Metadata } from "next";
import { Lalezar, Vazirmatn } from "next/font/google";
import type { ReactNode } from "react";
import { Providers } from "@/components/providers";
import { BRAND, SITE_URL } from "@/lib/seo";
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
  metadataBase: new URL(SITE_URL),
  title: {
    default: BRAND.defaultTitle,
    template: `%s | ${BRAND.nameFa} (${BRAND.nameEn})`,
  },
  description: BRAND.defaultDescription,
  applicationName: `${BRAND.nameEn} | ${BRAND.nameFa}`,
  keywords: [
    BRAND.nameFa,
    BRAND.nameFaSpaced,
    BRAND.nameEn,
    "ویترین بازی",
    "کاتالوگ PS4",
    "کاتالوگ PS5",
    "فروشگاه بازی",
    "گیم‌نت",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "fa_IR",
    url: SITE_URL,
    siteName: `${BRAND.nameFa} (${BRAND.nameEn})`,
    title: BRAND.defaultTitle,
    description: BRAND.defaultDescription,
  },
  twitter: {
    card: "summary_large_image",
    title: BRAND.defaultTitle,
    description: BRAND.defaultDescription,
  },
  robots: {
    index: true,
    follow: true,
  },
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
