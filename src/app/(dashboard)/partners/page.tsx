import type { Metadata } from 'next';
import { PartnersManager } from '@/components/master/partners-manager';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listPartners } from '@/modules/partners/application/partner-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Toko Mitra' };

export default async function PartnersPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const partners = await listPartners(db, workspaceId);

  return <PartnersManager initialPartners={partners} />;
}
