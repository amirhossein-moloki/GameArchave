import { Suspense } from "react";
import { StorefrontCatalog } from "@/components/storefront/storefront-catalog";
import { fetchStoreServer, loadStoreInfo } from "@/lib/store-server";
import type { PaginatedGamesResponse, StoreCompanySummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function StoreGamesDirectoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ store: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { store: storeSlug } = await params;
  const resolvedSearch = await searchParams;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(resolvedSearch)) {
    if (typeof v === "string" && v) qs.set(k, v);
  }

  const [{ data: storeInfo }, { data: companies }, { data: games }] =
    await Promise.all([
      loadStoreInfo(storeSlug),
      fetchStoreServer<StoreCompanySummary[]>(
        `/api/stores/${encodeURIComponent(storeSlug)}/companies`,
      ),
      fetchStoreServer<PaginatedGamesResponse>(
        `/api/stores/${encodeURIComponent(storeSlug)}/games${qs.toString() ? `?${qs.toString()}` : ""}`,
      ),
    ]);

  if (!storeInfo) return null;

  const emptyGames: PaginatedGamesResponse = {
    items: [],
    total_count: 0,
    page: 1,
    per_page: 20,
    total_pages: 1,
  };

  return (
    <Suspense
      fallback={
        <div className="max-w-[1360px] mx-auto px-6 py-8">
          <div className="h-96 rounded-md bg-surface-low animate-pulse" />
        </div>
      }
    >
      <StorefrontCatalog
        store={storeInfo}
        companies={companies ?? []}
        initialGames={games ?? emptyGames}
        featuredGames={emptyGames}
      />
    </Suspense>
  );
}
