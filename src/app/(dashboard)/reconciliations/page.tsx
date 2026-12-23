import type { Metadata } from 'next';
import { ReconciliationsManager } from '@/components/reconciliations/reconciliations-manager';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listPartners } from '@/modules/partners/application/partner-service';
import { listReconciliations } from '@/modules/reconciliations/application/reconciliation-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Rekonsiliasi' };

export default async function ReconciliationsPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const [reconciliations, partners] = await Promise.all([
    listReconciliations(db, workspaceId),
    listPartners(db, workspaceId),
  ]);

  return (
    <ReconciliationsManager
      initialReconciliations={reconciliations}
      partners={partners.map((p) => ({ id: p.id, name: p.name, isActive: p.isActive }))}
    />
  );
}
