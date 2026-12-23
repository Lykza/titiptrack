import type { Metadata } from 'next';
import { ReportsView } from '@/components/reporting/reports-view';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listPartners } from '@/modules/partners/application/partner-service';
import { getOperationalFinancialReport } from '@/modules/reporting/application/reporting-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Laporan' };

export default async function ReportsPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const [report, partners] = await Promise.all([
    getOperationalFinancialReport(db, workspaceId),
    listPartners(db, workspaceId),
  ]);

  return (
    <ReportsView
      initialReport={report}
      partners={partners.map((p) => ({ id: p.id, name: p.name }))}
    />
  );
}
