import type { Metadata } from 'next';
import { ReturnsManager } from '@/components/returns/returns-manager';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listPartners } from '@/modules/partners/application/partner-service';
import { listProducts } from '@/modules/products/application/product-service';
import { listReturns } from '@/modules/returns/application/return-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Retur' };

export default async function ReturnsPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const [returns, partners, products] = await Promise.all([
    listReturns(db, workspaceId),
    listPartners(db, workspaceId),
    listProducts(db, workspaceId),
  ]);

  return (
    <ReturnsManager
      initialReturns={returns}
      partners={partners.map((p) => ({ id: p.id, name: p.name, isActive: p.isActive }))}
      products={products.map((p) => ({
        id: p.id,
        name: p.name,
        unit: p.unit,
        isActive: p.isActive,
      }))}
    />
  );
}
