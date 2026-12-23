import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getReadyDb } from '@/db';
import { todayBusinessDate } from '@/lib/date';
import { NotFoundError } from '@/lib/errors';
import { PartnerPortalClient } from '@/components/portal/partner-portal-client';
import { getPartnerPortalView } from '@/modules/partners/application/portal-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Portal Toko Mitra' };

export default async function PartnerPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const db = await getReadyDb();

  let portalData;
  try {
    portalData = await getPartnerPortalView(db, token);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  return (
    <PartnerPortalClient
      token={token}
      initialData={portalData}
      todayDate={todayBusinessDate()}
    />
  );
}
