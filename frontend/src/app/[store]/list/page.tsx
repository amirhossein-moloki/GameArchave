import { InstallListView } from "@/components/storefront/install-list-view";
import { loadStoreInfo } from "@/lib/store-server";

export const dynamic = "force-dynamic";

export default async function StoreListPage({
  params,
}: {
  params: Promise<{ store: string }>;
}) {
  const { store: storeSlug } = await params;
  const { data: storeInfo } = await loadStoreInfo(storeSlug);
  if (!storeInfo) return null;

  return (
    <InstallListView storeSlug={storeInfo.slug} storeName={storeInfo.name_fa} />
  );
}
