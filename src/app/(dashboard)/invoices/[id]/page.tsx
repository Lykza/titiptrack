import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { InvoiceDetailViewClient } from '@/components/finance/invoice-detail-view';
import { NotFoundError } from '@/lib/errors';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getBusinessProfile } from '@/modules/business-profile/application/business-profile-service';
import { listDocumentsForEntity } from '@/modules/documents/application/document-service';
import { buildInvoiceWhatsappMessage } from '@/modules/documents/domain/whatsapp-template';
import { getInvoiceDetail } from '@/modules/finance/application/invoice-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Detail Tagihan' };

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { db, workspaceId } = await requirePageAdmin();
  const { id } = await params;

  let detail;
  let documents;
  let business;
  try {
    [detail, documents, business] = await Promise.all([
      getInvoiceDetail(db, workspaceId, id),
      listDocumentsForEntity(db, workspaceId, 'invoices', id),
      getBusinessProfile(db, workspaceId),
    ]);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  const defaultWhatsappMessage = buildInvoiceWhatsappMessage({
    businessName: business.businessName,
    detail,
  });

  return (
    <InvoiceDetailViewClient
      initialDetail={detail}
      initialDocuments={documents}
      defaultWhatsappMessage={defaultWhatsappMessage}
    />
  );
}
