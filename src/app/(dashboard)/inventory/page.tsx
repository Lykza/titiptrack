import type { Metadata } from 'next';
import { InventoryManager } from '@/components/inventory/inventory-manager';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  getInventoryPositions,
  listStockLedger,
} from '@/modules/inventory/application/inventory-service';
import { listPartners } from '@/modules/partners/application/partner-service';
import { listProducts } from '@/modules/products/application/product-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Stok' };

export default async function InventoryPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const [positions, ledger, partners, products] = await Promise.all([
    getInventoryPositions(db, workspaceId),
    listStockLedger(db, workspaceId),
    listPartners(db, workspaceId),
    listProducts(db, workspaceId),
  ]);

  return (
    <InventoryManager
      initialPositions={positions}
      initialLedger={ledger}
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
