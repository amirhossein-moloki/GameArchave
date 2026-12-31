import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { GameDetailView } from "@/components/storefront/game-detail-view";
import { mediaUrl } from "@/lib/format";
import { absoluteUrl, BRAND, breadcrumbJsonLd } from "@/lib/seo";
import { fetchStoreServer } from "@/lib/store-server";
import type { GameDetailResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ store: string; slug: string }>;
}): Promise<Metadata> {
  const { store: storeSlug, slug } = await params;
  const { data } = await fetchStoreServer<GameDetailResponse>(
    `/api/stores/${encodeURIComponent(storeSlug)}/games/${encodeURIComponent(slug)}?lang=fa`,
  );
  if (!data) return { title: "بازی یافت نشد" };

  const g = data.detail.summary;
  const platforms = g.platforms.map((p) => p.name).join(" / ") || "PlayStation";
  const title = `${data.detail.title_fa || g.title} (${platforms})`;
  const description =
    (data.detail.description_fa || g.description || "").slice(0, 160) ||
    `معرفی، تصاویر و اطلاعات بازی ${g.title} برای ${platforms} در ${BRAND.nameFa}.`;
  const cover = mediaUrl(g.ps5_cover_path ?? g.ps4_cover_path);
  const absCover = cover ? absoluteUrl(cover) : undefined;
  const canonical = absoluteUrl(
    `/${encodeURIComponent(storeSlug)}/games/${encodeURIComponent(slug)}`,
  );

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: "website",
      locale: "fa_IR",
      url: canonical,
      title,
      description,
      images: absCover ? [{ url: absCover }] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: absCover ? [absCover] : undefined,
    },
  };
}

export default async function StoreGameDetailPage({
  params,
}: {
  params: Promise<{ store: string; slug: string }>;
}) {
  const { store: storeSlug, slug } = await params;
  const { data } = await fetchStoreServer<GameDetailResponse>(
    `/api/stores/${encodeURIComponent(storeSlug)}/games/${encodeURIComponent(slug)}?lang=fa`,
  );

  if (!data) notFound();

  const g = data.detail.summary;
  const cover = mediaUrl(g.ps5_cover_path ?? g.ps4_cover_path);
  const pageUrl = absoluteUrl(
    `/${encodeURIComponent(storeSlug)}/games/${encodeURIComponent(slug)}`,
  );
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "VideoGame",
        name: data.detail.title_fa || g.title,
        alternateName: data.detail.title_en || undefined,
        description: data.detail.description_fa || g.description || undefined,
        url: pageUrl,
        image: cover ? absoluteUrl(cover) : undefined,
        gamePlatform: g.platforms.map((p) => p.name),
        datePublished: g.release_date ?? undefined,
        publisher: g.company_name
          ? { "@type": "Organization", name: g.company_name }
          : undefined,
        genre: data.detail.categories.map((c) => c.name_fa || c.name_en),
      },
      breadcrumbJsonLd([
        { name: BRAND.nameFa, path: "/" },
        { name: storeSlug, path: `/${encodeURIComponent(storeSlug)}` },
        { name: data.detail.title_fa || g.title },
      ]),
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
      />
      <GameDetailView
        storeSlug={storeSlug}
        detail={data.detail}
        related={data.related}
      />
    </>
  );
}
