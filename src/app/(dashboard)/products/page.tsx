import type { Metadata } from 'next';
import { ProductsManager } from '@/components/master/products-manager';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listProducts } from '@/modules/products/application/product-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Produk' };

export default async function ProductsPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const products = await listProducts(db, workspaceId);

  return <ProductsManager initialProducts={products} />;
}
