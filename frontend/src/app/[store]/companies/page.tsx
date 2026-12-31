import type { Metadata } from "next";
import { CompaniesDirectory } from "@/components/storefront/companies-directory";
import { fetchStoreServer } from "@/lib/store-server";
import type { StoreCompanySummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ store: string }>;
}): Promise<Metadata> {
  const { store: storeSlug } = await params;
  return {
    title: "استودیوها و شرکت‌های بازی‌سازی",
    description: "مرور بازی‌های PS4 و PS5 بر اساس استودیو و شرکت سازنده.",
    alternates: { canonical: `/${encodeURIComponent(storeSlug)}/companies` },
  };
}

export default async function StoreCompaniesPage({
  params,
}: {
  params: Promise<{ store: string }>;
}) {
  const { store: storeSlug } = await params;
  const { data: companies } = await fetchStoreServer<StoreCompanySummary[]>(
    `/api/stores/${encodeURIComponent(storeSlug)}/companies`,
  );

  return (
    <CompaniesDirectory storeSlug={storeSlug} companies={companies ?? []} />
  );
}
