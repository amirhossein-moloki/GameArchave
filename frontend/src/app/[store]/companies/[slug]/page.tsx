import { ArrowRight, Gamepad2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GameCard } from "@/components/storefront/game-card";
import { formatNumber, mediaUrl } from "@/lib/format";
import { absoluteUrl, BRAND, breadcrumbJsonLd } from "@/lib/seo";
import { fetchStoreServer } from "@/lib/store-server";
import type { StoreCompanyDetailResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ store: string; slug: string }>;
}): Promise<Metadata> {
  const { store: storeSlug, slug } = await params;
  const { data } = await fetchStoreServer<StoreCompanyDetailResponse>(
    `/api/stores/${encodeURIComponent(storeSlug)}/companies/${encodeURIComponent(slug)}?lang=fa`,
  );
  if (!data) return { title: "استودیو یافت نشد" };

  const { company, games } = data;
  const title = `بازی‌های ${company.name_fa}${company.name_en ? ` (${company.name_en})` : ""}`;
  const description =
    (company.description_fa || "").slice(0, 160) ||
    `آرشیو بازی‌های ${company.name_fa} برای PS4 و PS5 در ${BRAND.nameFa}.`;
  const img =
    mediaUrl(company.banner_path) ??
    mediaUrl(company.logo_path) ??
    mediaUrl(games[0]?.ps5_cover_path ?? games[0]?.ps4_cover_path);
  const absImg = img ? absoluteUrl(img) : undefined;
  const canonical = absoluteUrl(
    `/${encodeURIComponent(storeSlug)}/companies/${encodeURIComponent(slug)}`,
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
      images: absImg ? [{ url: absImg }] : undefined,
    },
  };
}

export default async function StoreCompanyPage({
  params,
}: {
  params: Promise<{ store: string; slug: string }>;
}) {
  const { store: storeSlug, slug } = await params;
  const { data } = await fetchStoreServer<StoreCompanyDetailResponse>(
    `/api/stores/${encodeURIComponent(storeSlug)}/companies/${encodeURIComponent(slug)}?lang=fa`,
  );

  if (!data) notFound();

  const { company, games } = data;
  const breadcrumbLd = breadcrumbJsonLd([
    { name: BRAND.nameFa, path: "/" },
    { name: "استودیوها", path: `/${encodeURIComponent(storeSlug)}/companies` },
    { name: company.name_fa },
  ]);
  const banner =
    mediaUrl(company.banner_path) ??
    mediaUrl(games[0]?.ps5_cover_path ?? games[0]?.ps4_cover_path);
  const logo = mediaUrl(company.logo_path);

  return (
    <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col gap-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />
      {/* Studio Hero Banner matching Stitch _5 */}
      <section className="relative overflow-hidden rounded-md border border-outline-variant bg-surface-low min-h-[260px] flex flex-col justify-between">
        {banner ? (
          <img
            src={banner}
            alt={company.name_fa}
            className="absolute inset-0 w-full h-full object-cover opacity-35"
          />
        ) : (
          <div
            aria-hidden
            className="absolute inset-0 bg-gradient-to-l from-primary-container/25 via-surface-container to-surface-low"
          />
        )}
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-t from-[#0b0b0e] via-[#0b0b0e]/60 to-transparent"
        />

        <div className="relative z-10 p-5 sm:p-6">
          <Link
            href={`/${storeSlug}`}
            className="inline-flex items-center gap-1.5 rounded bg-surface-container/90 border border-outline-variant px-3 py-1.5 text-xs font-semibold text-on-surface hover:border-accent/60 transition-colors"
          >
            <ArrowRight className="h-3.5 w-3.5" />
            بازگشت به ویترین
          </Link>
        </div>

        <div className="relative z-10 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="shrink-0 h-16 w-16 sm:h-20 sm:w-20 rounded-md overflow-hidden border border-accent/50 bg-[#0b0b0e]/80 flex items-center justify-center">
              {logo ? (
                <img
                  src={logo}
                  alt={company.name_fa}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Gamepad2 className="h-8 w-8 text-accent" />
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1.5">
                <span className="rounded bg-primary-container px-2 py-0.5 text-[10px] font-bold text-white">
                  استودیو سازنده
                </span>
                {company.name_en ? (
                  <span dir="ltr" className="text-xs text-on-surface-variant font-medium">
                    {company.name_en}
                  </span>
                ) : null}
              </div>

              <h1 className="font-display text-2xl sm:text-4xl text-white">
                {company.name_fa}
              </h1>

              {company.description_fa ? (
                <p className="mt-2 text-xs sm:text-sm text-on-surface-variant max-w-2xl leading-relaxed">
                  {company.description_fa}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-6 shrink-0 border-t lg:border-t-0 border-outline-variant pt-4 lg:pt-0">
            <div>
              <p className="text-lg font-extrabold text-accent">
                {formatNumber(games.length)} عنوان
              </p>
              <p className="text-[11px] text-on-surface-variant">
                موجود در فروشگاه
              </p>
            </div>
            <div>
              <p dir="ltr" className="text-lg font-extrabold text-white text-right">
                PS4 / PS5
              </p>
              <p className="text-[11px] text-on-surface-variant">
                پلتفرم‌های پشتیبانی‌شده
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <div className="flex items-baseline gap-2.5">
          <h2 className="text-lg sm:text-xl font-extrabold text-on-surface">
            عناوین موجود استودیو
          </h2>
          <span className="text-xs text-on-surface-variant">
            {formatNumber(games.length)} بازی
          </span>
        </div>

        {games.length === 0 ? (
          <div className="rounded-md bg-surface-low border border-outline-variant p-12 text-center text-sm text-on-surface-variant">
            در حال حاضر بازی فعالی از این استودیو در این فروشگاه موجود نیست.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {games.map((game) => (
              <GameCard key={game.id} storeSlug={storeSlug} game={game} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
