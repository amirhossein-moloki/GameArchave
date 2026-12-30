import { notFound } from "next/navigation";
import { GameDetailView } from "@/components/storefront/game-detail-view";
import { fetchStoreServer } from "@/lib/store-server";
import type { GameDetailResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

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

  return (
    <GameDetailView
      storeSlug={storeSlug}
      detail={data.detail}
      related={data.related}
    />
  );
}
