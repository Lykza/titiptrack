import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase } from '@/db';
import {
  partnerAgreements,
  partnerProducts,
  partners,
  products,
  type PartnerAgreementRecord,
  type PartnerProductRecord,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { percentToBps } from '@/lib/money';
import { recordAudit } from '@/modules/audit/application/audit-service';
import type {
  CreateAgreementVersionInput,
  UpsertPartnerProductInput,
} from '../domain/validation';

export interface AgreementOverviewRow extends PartnerAgreementRecord {
  partnerName: string;
  partnerActive: boolean;
}

export interface PartnerProductOverviewRow extends PartnerProductRecord {
  partnerName: string;
  productName: string;
  productSku: string | null;
  productUnit: string;
  defaultSellingPrice: number;
  defaultCommissionBps: number;
  defaultDamageCharge: number | null;
  defaultLossCharge: number | null;
}

export async function listActivePartnerProductOverrides(
  db: AppDatabase,
  workspaceId: string,
  filter: { partnerId?: string; productId?: string } = {}
): Promise<PartnerProductOverviewRow[]> {
  const conditions = [
    eq(partnerProducts.workspaceId, workspaceId),
    eq(partnerProducts.isActive, true),
  ];
  if (filter.partnerId) {
    conditions.push(eq(partnerProducts.partnerId, filter.partnerId));
  }
  if (filter.productId) {
    conditions.push(eq(partnerProducts.productId, filter.productId));
  }

  return db
    .select({
      id: partnerProducts.id,
      workspaceId: partnerProducts.workspaceId,
      partnerId: partnerProducts.partnerId,
      productId: partnerProducts.productId,
      sellingPrice: partnerProducts.sellingPrice,
      commissionBps: partnerProducts.commissionBps,
      damageChargeValue: partnerProducts.damageChargeValue,
      lossChargeValue: partnerProducts.lossChargeValue,
      effectiveFrom: partnerProducts.effectiveFrom,
      effectiveUntil: partnerProducts.effectiveUntil,
      isActive: partnerProducts.isActive,
      createdAt: partnerProducts.createdAt,
      updatedAt: partnerProducts.updatedAt,
      partnerName: partners.name,
      productName: products.name,
      productSku: products.sku,
      productUnit: products.unit,
      defaultSellingPrice: products.defaultSellingPrice,
      defaultCommissionBps: products.defaultCommissionBps,
      defaultDamageCharge: products.defaultDamageCharge,
      defaultLossCharge: products.defaultLossCharge,
    })
    .from(partnerProducts)
    .innerJoin(partners, eq(partnerProducts.partnerId, partners.id))
    .innerJoin(products, eq(partnerProducts.productId, products.id))
    .where(and(...conditions))
    .orderBy(desc(partnerProducts.createdAt))
    .all();
}

export async function listAgreements(
  db: AppDatabase,
  workspaceId: string,
  filter: { partnerId?: string; activeOnly?: boolean } = {}
): Promise<AgreementOverviewRow[]> {
  const conditions = [eq(partnerAgreements.workspaceId, workspaceId)];
  if (filter.partnerId) {
    conditions.push(eq(partnerAgreements.partnerId, filter.partnerId));
  }
  if (filter.activeOnly) {
    conditions.push(eq(partnerAgreements.status, 'ACTIVE'));
  }

  return db
    .select({
      id: partnerAgreements.id,
      workspaceId: partnerAgreements.workspaceId,
      partnerId: partnerAgreements.partnerId,
      versionNumber: partnerAgreements.versionNumber,
      effectiveFrom: partnerAgreements.effectiveFrom,
      effectiveUntil: partnerAgreements.effectiveUntil,
      paymentMode: partnerAgreements.paymentMode,
      returnTerms: partnerAgreements.returnTerms,
      damageResponsibility: partnerAgreements.damageResponsibility,
      lossResponsibility: partnerAgreements.lossResponsibility,
      damageChargeValue: partnerAgreements.damageChargeValue,
      lossChargeValue: partnerAgreements.lossChargeValue,
      notes: partnerAgreements.notes,
      status: partnerAgreements.status,
      createdAt: partnerAgreements.createdAt,
      updatedAt: partnerAgreements.updatedAt,
      partnerName: partners.name,
      partnerActive: partners.isActive,
    })
    .from(partnerAgreements)
    .innerJoin(partners, eq(partnerAgreements.partnerId, partners.id))
    .where(and(...conditions))
    .orderBy(desc(partnerAgreements.createdAt), desc(partnerAgreements.versionNumber))
    .all();
}

export async function createAgreementVersion(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: CreateAgreementVersionInput
): Promise<PartnerAgreementRecord> {
  const now = nowUtcIso();
  const id = randomUUID();

  await runWriteTransaction(db, async (tx) => {
    const partner = await tx
      .select()
      .from(partners)
      .where(and(eq(partners.id, input.partnerId), eq(partners.workspaceId, workspaceId)))
      .get();
    if (!partner) {
      throw new NotFoundError('Toko mitra tidak ditemukan.');
    }
    if (!partner.isActive) {
      throw new ValidationError('Toko mitra sedang nonaktif. Aktifkan kembali sebelum membuat kesepakatan.');
    }

    const previous = await tx
      .select()
      .from(partnerAgreements)
      .where(eq(partnerAgreements.partnerId, input.partnerId))
      .orderBy(desc(partnerAgreements.versionNumber))
      .all();

    const activePrev = previous.find((a) => a.status === 'ACTIVE');
    const nextVersion = previous.length > 0 ? previous[0].versionNumber + 1 : 1;

    if (activePrev) {
      await tx
        .update(partnerAgreements)
        .set({ status: 'SUPERSEDED', updatedAt: now })
        .where(eq(partnerAgreements.id, activePrev.id))
        .run();
    }

    const damageChargeValue =
      input.damageResponsibility === 'PARTNER' ? (input.damageChargeValue ?? null) : null;
    const lossChargeValue =
      input.lossResponsibility === 'PARTNER' ? (input.lossChargeValue ?? null) : null;

    await tx
      .insert(partnerAgreements)
      .values({
        id,
        workspaceId,
        partnerId: input.partnerId,
        versionNumber: nextVersion,
        effectiveFrom: input.effectiveFrom,
        effectiveUntil: input.effectiveUntil ?? null,
        paymentMode: input.paymentMode,
        returnTerms: input.returnTerms,
        damageResponsibility: input.damageResponsibility,
        lossResponsibility: input.lossResponsibility,
        damageChargeValue,
        lossChargeValue,
        notes: input.notes,
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'AGREEMENT_VERSION_CREATED',
      entityType: 'partner_agreements',
      entityId: id,
      beforeData: activePrev
        ? { id: activePrev.id, versionNumber: activePrev.versionNumber }
        : null,
      afterData: {
        partnerId: input.partnerId,
        versionNumber: nextVersion,
        paymentMode: input.paymentMode,
        damageResponsibility: input.damageResponsibility,
        lossResponsibility: input.lossResponsibility,
        damageChargeValue,
        lossChargeValue,
      },
    });
  });

  const created = await db
    .select()
    .from(partnerAgreements)
    .where(eq(partnerAgreements.id, id))
    .get();
  if (!created) throw new NotFoundError('Kesepakatan tidak ditemukan.');
  return created;
}

export async function upsertPartnerProductOverride(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: UpsertPartnerProductInput
): Promise<PartnerProductRecord> {
  const now = nowUtcIso();
  const id = randomUUID();
  const commissionBps =
    input.commissionPercent !== null && input.commissionPercent !== undefined
      ? percentToBps(input.commissionPercent)
      : null;

  await runWriteTransaction(db, async (tx) => {
    const partner = await tx
      .select()
      .from(partners)
      .where(and(eq(partners.id, input.partnerId), eq(partners.workspaceId, workspaceId)))
      .get();
    if (!partner) throw new NotFoundError('Toko mitra tidak ditemukan.');

    const product = await tx
      .select()
      .from(products)
      .where(and(eq(products.id, input.productId), eq(products.workspaceId, workspaceId)))
      .get();
    if (!product) throw new NotFoundError('Produk tidak ditemukan.');

    const existingActive = await tx
      .select()
      .from(partnerProducts)
      .where(
        and(
          eq(partnerProducts.workspaceId, workspaceId),
          eq(partnerProducts.partnerId, input.partnerId),
          eq(partnerProducts.productId, input.productId),
          eq(partnerProducts.isActive, true)
        )
      )
      .get();

    if (existingActive) {
      await tx
        .update(partnerProducts)
        .set({ isActive: false, updatedAt: now })
        .where(eq(partnerProducts.id, existingActive.id))
        .run();
    }

    await tx
      .insert(partnerProducts)
      .values({
        id,
        workspaceId,
        partnerId: input.partnerId,
        productId: input.productId,
        sellingPrice: input.sellingPrice ?? null,
        commissionBps,
        damageChargeValue: input.damageChargeValue ?? null,
        lossChargeValue: input.lossChargeValue ?? null,
        effectiveFrom: input.effectiveFrom,
        effectiveUntil: input.effectiveUntil ?? null,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PARTNER_PRODUCT_OVERRIDE_SET',
      entityType: 'partner_products',
      entityId: id,
      beforeData: existingActive ? { id: existingActive.id } : null,
      afterData: {
        partnerId: input.partnerId,
        productId: input.productId,
        sellingPrice: input.sellingPrice ?? null,
        commissionBps,
        damageChargeValue: input.damageChargeValue ?? null,
        lossChargeValue: input.lossChargeValue ?? null,
      },
    });
  });

  const created = await db.select().from(partnerProducts).where(eq(partnerProducts.id, id)).get();
  if (!created) throw new NotFoundError('Ketentuan produk mitra tidak ditemukan.');
  return created;
}

export async function deactivatePartnerProductOverride(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string
): Promise<void> {
  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(partnerProducts)
      .where(and(eq(partnerProducts.id, id), eq(partnerProducts.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Ketentuan produk mitra tidak ditemukan.');
    }
    if (!existing.isActive) return;

    await tx
      .update(partnerProducts)
      .set({ isActive: false, updatedAt: nowUtcIso() })
      .where(and(eq(partnerProducts.id, id), eq(partnerProducts.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PARTNER_PRODUCT_OVERRIDE_DEACTIVATED',
      entityType: 'partner_products',
      entityId: id,
      beforeData: { partnerId: existing.partnerId, productId: existing.productId },
    });
  });
}
