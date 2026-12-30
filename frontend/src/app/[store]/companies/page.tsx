import { CompaniesDirectory } from "@/components/storefront/companies-directory";
import { fetchStoreServer } from "@/lib/store-server";
import type { StoreCompanySummary } from "@/lib/types";

export const dynamic = "force-dynamic";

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
