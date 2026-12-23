import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReconciliationDetailViewClient } from '@/components/reconciliations/reconciliation-detail-view';
import { NotFoundError } from '@/lib/errors';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getBusinessProfile } from '@/modules/business-profile/application/business-profile-service';
import { listDocumentsForEntity } from '@/modules/documents/application/document-service';
import { buildReconciliationWhatsappMessage } from '@/modules/documents/domain/whatsapp-template';
import { listPartners } from '@/modules/partners/application/partner-service';
import { getReconciliationDetail } from '@/modules/reconciliations/application/reconciliation-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Detail Rekonsiliasi' };

export default async function ReconciliationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { db, workspaceId } = await requirePageAdmin();
  const { id } = await params;

  let detail;
  let partners;
  let documents;
  let business;
  try {
    [detail, partners, documents, business] = await Promise.all([
      getReconciliationDetail(db, workspaceId, id),
      listPartners(db, workspaceId),
      listDocumentsForEntity(db, workspaceId, 'reconciliations', id),
      getBusinessProfile(db, workspaceId),
    ]);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  const defaultWhatsappMessage = buildReconciliationWhatsappMessage({
    businessName: business.businessName,
    detail,
  });

  return (
    <ReconciliationDetailViewClient
      initialDetail={detail}
      partners={partners.map((p) => ({ id: p.id, name: p.name, isActive: p.isActive }))}
      initialDocuments={documents}
      defaultWhatsappMessage={defaultWhatsappMessage}
    />
  );
}
