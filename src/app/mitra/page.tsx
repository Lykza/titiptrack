import type { Metadata } from 'next';
import { PartnerAccountDashboard } from '@/components/portal/partner-account-dashboard';
import { todayBusinessDate } from '@/lib/date';
import {
  getLinkedPartnerPortalView,
  listLinkedPartnerStores,
} from '@/modules/partners/application/partner-account-service';
import { requirePagePartnerAccount } from '@/modules/partners/infrastructure/partner-session-cookie';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Portal Toko Mitra',
};

export default async function PartnerAccountPage({
  searchParams,
}: {
  searchParams: Promise<{ store?: string }>;
}) {
  const { db, account } = await requirePagePartnerAccount();
  const { store } = await searchParams;

  const stores = await listLinkedPartnerStores(db, account.id);
  const selectedStore =
    (store ? stores.find((s) => s.partnerId === store) : undefined) ?? stores[0] ?? null;

  const initialPortalView = selectedStore
    ? await getLinkedPartnerPortalView(db, account.id, selectedStore.partnerId).catch(() => null)
    : null;

  return (
    <PartnerAccountDashboard
      account={account}
      initialStores={stores}
      initialActiveStoreId={selectedStore?.partnerId ?? null}
      initialPortalView={initialPortalView}
      todayDate={todayBusinessDate()}
    />
  );
}
