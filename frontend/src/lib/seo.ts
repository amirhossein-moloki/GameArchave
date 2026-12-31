export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://gamerack.ir"
).replace(/\/+$/, "");

export const BRAND = {
  nameFa: "گیم‌رک",
  nameFaSpaced: "گیم رک",
  nameEn: "GameRack",
  domain: "gamerack.ir",
  defaultTitle: "گیم‌رک (GameRack) — کاتالوگ آنلاین اختصاصی برای فروشگاه بازی",
  defaultDescription:
    "ویترین دیجیتال بازی‌های PS4 و PS5 برای فروشگاه‌های بازی و گیم‌نت‌ها؛ معرفی حرفه‌ای، فیلتر سریع و لیست آماده برای نصب مشتری با پلتفرم گیم‌رک (GameRack).",
  logoPath: "/gamerack-logo.jpg",
} as const;

export function absoluteUrl(path: string): string {
  if (!path) return SITE_URL;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export function brandOrganizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organization`,
    name: BRAND.nameFa,
    alternateName: [BRAND.nameFaSpaced, BRAND.nameEn, BRAND.domain],
    url: SITE_URL,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl(BRAND.logoPath),
    },
  };
}

export function brandWebSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#website`,
    name: `${BRAND.nameFa} — ${BRAND.nameEn}`,
    alternateName: [BRAND.nameFa, BRAND.nameFaSpaced, BRAND.nameEn],
    url: SITE_URL,
    inLanguage: "fa-IR",
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

export function brandSoftwareAppJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: `${BRAND.nameFa} (${BRAND.nameEn})`,
    alternateName: [BRAND.nameFaSpaced, BRAND.nameEn],
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    inLanguage: "fa-IR",
    url: SITE_URL,
    description: BRAND.defaultDescription,
    publisher: { "@id": `${SITE_URL}/#organization` },
  };
}

export function breadcrumbJsonLd(
  items: Array<{ name: string; path?: string }>,
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((entry, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: entry.name,
      ...(entry.path ? { item: absoluteUrl(entry.path) } : {}),
    })),
  };
}
