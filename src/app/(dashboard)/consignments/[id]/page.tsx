import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ConsignmentDetailViewClient } from '@/components/consignments/consignment-detail-view';
import { NotFoundError } from '@/lib/errors';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getConsignmentDetail } from '@/modules/consignments/application/consignment-service';
import { listPartners } from '@/modules/partners/application/partner-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Detail Penitipan Barang' };

export default async function ConsignmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { db, workspaceId } = await requirePageAdmin();
  const { id } = await params;

  let detail;
  let partners;
  try {
    [detail, partners] = await Promise.all([
      getConsignmentDetail(db, workspaceId, id),
      listPartners(db, workspaceId),
    ]);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  return (
    <ConsignmentDetailViewClient
      initialDetail={detail}
      partners={partners.map((p) => ({ id: p.id, name: p.name, isActive: p.isActive }))}
    />
  );
}
