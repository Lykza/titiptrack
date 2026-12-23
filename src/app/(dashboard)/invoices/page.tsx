import type { Metadata } from 'next';
import { InvoicesManager } from '@/components/finance/invoices-manager';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listInvoices } from '@/modules/finance/application/invoice-service';
import { listPartners } from '@/modules/partners/application/partner-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Tagihan' };

export default async function InvoicesPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const [invoices, partners] = await Promise.all([
    listInvoices(db, workspaceId),
    listPartners(db, workspaceId),
  ]);

  return (
    <InvoicesManager
      initialInvoices={invoices}
      partners={partners.map((p) => ({ id: p.id, name: p.name, isActive: p.isActive }))}
    />
  );
}
