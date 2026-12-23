import type { Metadata } from 'next';
import { ConsignmentsManager } from '@/components/consignments/consignments-manager';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listConsignments } from '@/modules/consignments/application/consignment-service';
import { listPartners } from '@/modules/partners/application/partner-service';
import { listProducts } from '@/modules/products/application/product-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Penitipan Barang' };

export default async function ConsignmentsPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const [consignments, partners, products] = await Promise.all([
    listConsignments(db, workspaceId),
    listPartners(db, workspaceId),
    listProducts(db, workspaceId, { status: 'ACTIVE' }),
  ]);

  return (
    <ConsignmentsManager
      initialConsignments={consignments}
      partners={partners.map((p) => ({ id: p.id, name: p.name, isActive: p.isActive }))}
      activeProducts={products}
    />
  );
}
