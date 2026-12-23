import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PartnerDetailClient } from '@/components/master/partner-detail-view';
import { NotFoundError } from '@/lib/errors';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getPartnerDetail } from '@/modules/partners/application/partner-service';
import { listProducts } from '@/modules/products/application/product-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Detail Toko Mitra' };

export default async function PartnerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { db, workspaceId } = await requirePageAdmin();
  const { id } = await params;

  let detail;
  let activeProducts;
  try {
    [detail, activeProducts] = await Promise.all([
      getPartnerDetail(db, workspaceId, id),
      listProducts(db, workspaceId, { status: 'ACTIVE' }),
    ]);
  } catch (error) {
    if (error instanceof NotFoundError) {
      notFound();
    }
    throw error;
  }

  return <PartnerDetailClient initialDetail={detail} activeProducts={activeProducts} />;
}
