import type { Metadata } from 'next';
import { PaymentsManager } from '@/components/finance/payments-manager';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listInvoices } from '@/modules/finance/application/invoice-service';
import { listPayments } from '@/modules/finance/application/payment-service';
import { listPartners } from '@/modules/partners/application/partner-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Pembayaran' };

export default async function PaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ partnerId?: string; invoiceId?: string }>;
}) {
  const { db, workspaceId } = await requirePageAdmin();
  const [{ partnerId, invoiceId }, payments, allInvoices, partners] = await Promise.all([
    searchParams,
    listPayments(db, workspaceId),
    listInvoices(db, workspaceId),
    listPartners(db, workspaceId),
  ]);

  const openInvoices = allInvoices.filter(
    (inv) => inv.status === 'ISSUED' || inv.status === 'PARTIALLY_PAID'
  );

  return (
    <PaymentsManager
      initialPayments={payments}
      initialOpenInvoices={openInvoices}
      partners={partners.map((p) => ({ id: p.id, name: p.name, isActive: p.isActive }))}
      prefillPartnerId={partnerId}
      prefillInvoiceId={invoiceId}
    />
  );
}
