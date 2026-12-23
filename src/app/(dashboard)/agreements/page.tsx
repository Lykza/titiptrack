import type { Metadata } from 'next';
import { AgreementsManager } from '@/components/master/agreements-manager';
import {
  listActivePartnerProductOverrides,
  listAgreements,
} from '@/modules/agreements/application/agreement-service';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listPartners } from '@/modules/partners/application/partner-service';
import { listProducts } from '@/modules/products/application/product-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Kesepakatan' };

export default async function AgreementsPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const [agreements, partners, overrides, products] = await Promise.all([
    listAgreements(db, workspaceId),
    listPartners(db, workspaceId),
    listActivePartnerProductOverrides(db, workspaceId),
    listProducts(db, workspaceId, { status: 'ACTIVE' }),
  ]);

  return (
    <AgreementsManager
      initialAgreements={agreements}
      partners={partners}
      initialOverrides={overrides}
      activeProducts={products}
    />
  );
}
