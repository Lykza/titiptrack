import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { ForbiddenError } from '@/lib/errors';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { registerUser } from '@/modules/auth/application/auth-service';
import {
  createBatchConsignments,
  createConsignment,
} from '@/modules/consignments/application/consignment-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import {
  FREE_PLAN_LIMITS,
  getWorkspacePlanSummary,
  listAllWorkspacesForSuperAdmin,
  setWorkspacePlan,
} from '@/modules/plans/application/plan-service';
import { createProduct } from '@/modules/products/application/product-service';

describe('Subscription plans: Free (2 partners, 3 products, 5 consignments) vs Pro (unlimited)', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
  });

  afterEach(() => {
    db.$client.close();
  });

  it('enforces Free plan limits and unlocks unlimited usage after upgrading to Pro', async () => {
    const reg = await registerUser(db, {
      name: 'UMKM Pemula',
      email: 'pemula@umkm.id',
      password: 'PasswordKuat123!',
    });
    const wsId = reg.user.workspaceId;
    const userId = reg.user.id;

    const initialSummary = await getWorkspacePlanSummary(db, wsId);
    expect(initialSummary.plan).toBe('FREE');
    expect(initialSummary.limits).toEqual(FREE_PLAN_LIMITS);

    // Free plan allows up to 2 partners; 3rd is blocked
    const p1 = await createPartner(db, wsId, userId, {
      name: 'Toko 1',
      whatsappNumber: '081111111111',
      address: '',
      notes: '',
    });
    await createPartner(db, wsId, userId, {
      name: 'Toko 2',
      whatsappNumber: '081222222222',
      address: '',
      notes: '',
    });
    await expect(
      createPartner(db, wsId, userId, {
        name: 'Toko 3',
        whatsappNumber: '081333333333',
        address: '',
        notes: '',
      })
    ).rejects.toThrow(ForbiddenError);

    // Free plan allows up to 3 products; 4th is blocked
    const prod1 = await createProduct(db, wsId, userId, {
      name: 'Produk 1',
      sku: 'P-1',
      defaultSellingPrice: 10_000,
      defaultCommissionPercent: 10,
      unit: 'pcs',
    });
    await createProduct(db, wsId, userId, {
      name: 'Produk 2',
      sku: 'P-2',
      defaultSellingPrice: 10_000,
      defaultCommissionPercent: 10,
      unit: 'pcs',
    });
    await createProduct(db, wsId, userId, {
      name: 'Produk 3',
      sku: 'P-3',
      defaultSellingPrice: 10_000,
      defaultCommissionPercent: 10,
      unit: 'pcs',
    });
    await expect(
      createProduct(db, wsId, userId, {
        name: 'Produk 4',
        sku: 'P-4',
        defaultSellingPrice: 10_000,
        defaultCommissionPercent: 10,
        unit: 'pcs',
      })
    ).rejects.toThrow(ForbiddenError);

    // Free plan allows up to 5 consignments; 6th (and overflowing batch) is blocked
    await createAgreementVersion(db, wsId, userId, {
      partnerId: p1.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: '',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PRODUCER',
      damageChargeValue: null,
      lossChargeValue: null,
      notes: '',
    });

    for (let i = 1; i <= 4; i += 1) {
      await createConsignment(db, wsId, userId, {
        partnerId: p1.id,
        consignmentDate: '2026-12-10',
        notes: `Kiriman ${i}`,
        items: [{ productId: prod1.id, quantity: 1, lineNotes: '' }],
        confirmImmediately: false,
      });
    }

    // Batch of 2 when 4 already exist (4 + 2 = 6 > 5) must be blocked atomically
    await expect(
      createBatchConsignments(db, wsId, userId, {
        productId: prod1.id,
        consignmentDate: '2026-12-10',
        notes: 'Batch melebihi kuota',
        confirmImmediately: false,
        allocations: [
          { partnerId: p1.id, quantity: 1, lineNotes: '' },
          { partnerId: p1.id, quantity: 1, lineNotes: '' },
        ],
      })
    ).rejects.toThrow(ForbiddenError);

    // 5th single consignment succeeds, 6th is blocked
    await createConsignment(db, wsId, userId, {
      partnerId: p1.id,
      consignmentDate: '2026-12-10',
      notes: 'Kiriman 5',
      items: [{ productId: prod1.id, quantity: 1, lineNotes: '' }],
      confirmImmediately: false,
    });
    await expect(
      createConsignment(db, wsId, userId, {
        partnerId: p1.id,
        consignmentDate: '2026-12-10',
        notes: 'Kiriman 6',
        items: [{ productId: prod1.id, quantity: 1, lineNotes: '' }],
        confirmImmediately: false,
      })
    ).rejects.toThrow(ForbiddenError);

    // Super admin listing shows accurate usage before upgrade
    const adminList = await listAllWorkspacesForSuperAdmin(db);
    const targetRow = adminList.find((w) => w.workspaceId === wsId);
    expect(targetRow?.plan).toBe('FREE');
    expect(targetRow?.usage).toEqual({ partners: 2, products: 3, consignments: 5 });

    // Upgrade to Pro -> unlocks unlimited partners, products, and consignments
    await setWorkspacePlan(db, userId, wsId, 'PRO');
    const proSummary = await getWorkspacePlanSummary(db, wsId);
    expect(proSummary.plan).toBe('PRO');
    expect(proSummary.limits).toBeNull();

    await expect(
      createPartner(db, wsId, userId, {
        name: 'Toko 3 Pro',
        whatsappNumber: '081333333333',
        address: '',
        notes: '',
      })
    ).resolves.toMatchObject({ name: 'Toko 3 Pro' });

    await expect(
      createProduct(db, wsId, userId, {
        name: 'Produk 4 Pro',
        sku: 'P-4',
        defaultSellingPrice: 10_000,
        defaultCommissionPercent: 10,
        unit: 'pcs',
      })
    ).resolves.toMatchObject({ name: 'Produk 4 Pro' });

    await expect(
      createConsignment(db, wsId, userId, {
        partnerId: p1.id,
        consignmentDate: '2026-12-10',
        notes: 'Kiriman 6 Pro',
        items: [{ productId: prod1.id, quantity: 2, lineNotes: '' }],
        confirmImmediately: false,
      })
    ).resolves.toBeTruthy();
  });
});
