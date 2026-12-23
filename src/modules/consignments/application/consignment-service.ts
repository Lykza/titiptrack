import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, like, lte, or } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase, type AppTransaction } from '@/db';
import {
  consignmentItems,
  consignments,
  partnerAgreements,
  partnerProducts,
  partners,
  products,
  type ConsignmentRecord,
  type PartnerAgreementRecord,
  type StockLedgerRecord,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { nextDocumentNumber } from '@/lib/sequence';
import { recordAudit } from '@/modules/audit/application/audit-service';
import {
  appendStockMovement,
  getPartnerProductStock,
  listLedgerBySource,
} from '@/modules/inventory/application/ledger-service';
import { assertCanCreateConsignments } from '@/modules/plans/application/plan-service';
import {
  buildConsignmentItemSnapshot,
  computeConsignmentLineSummary,
  isEffectiveOnDate,
  parseAgreementSnapshot,
  type ConsignmentAgreementSnapshot,
} from '../domain/snapshot';
import type {
  ConsignmentFormInput,
  ConsignmentLineInput,
  CreateBatchConsignmentsInput,
  CreateConsignmentInput,
  ReverseConsignmentInput,
} from '../domain/validation';

export type ConsignmentStatus = ConsignmentRecord['status'];

export interface ConsignmentListItem {
  id: string;
  partnerId: string;
  partnerName: string;
  referenceNumber: string | null;
  consignmentDate: string;
  status: ConsignmentStatus;
  notes: string;
  confirmedAt: string | null;
  reversedAt: string | null;
  createdAt: string;
  itemCount: number;
  totalQuantity: number;
  estimatedGrossTotal: number;
  estimatedCommissionTotal: number;
  estimatedNetTotal: number;
}

export interface ConsignmentDetailItem {
  id: string;
  productId: string;
  productName: string;
  productSku: string | null;
  productUnit: string;
  quantity: number;
  sellingPriceSnapshot: number;
  commissionBpsSnapshot: number;
  agreementSnapshot: ConsignmentAgreementSnapshot;
  lineNotes: string;
  estimatedGross: number;
  estimatedCommission: number;
  estimatedNet: number;
}

export interface ConsignmentDetailView {
  consignment: ConsignmentRecord;
  partner: {
    id: string;
    name: string;
    address: string;
    whatsappNumber: string;
    isActive: boolean;
  };
  items: ConsignmentDetailItem[];
  totals: {
    totalQuantity: number;
    estimatedGrossTotal: number;
    estimatedCommissionTotal: number;
    estimatedNetTotal: number;
  };
  ledgerEntries: StockLedgerRecord[];
}

export interface ConsignmentPreviewProductTerms {
  productId: string;
  productName: string;
  productSku: string | null;
  productUnit: string;
  sellingPrice: number;
  commissionBps: number;
  damageChargeValue: number;
  lossChargeValue: number;
  hasPartnerOverride: boolean;
}

export interface ConsignmentTermsPreview {
  partnerId: string;
  partnerName: string;
  consignmentDate: string;
  agreement: {
    id: string;
    versionNumber: number;
    effectiveFrom: string;
    effectiveUntil: string | null;
    paymentMode: 'PER_RECONCILIATION' | 'COMBINED';
    returnTerms: string;
    damageResponsibility: 'PARTNER' | 'PRODUCER';
    lossResponsibility: 'PARTNER' | 'PRODUCER';
    damageChargeValue: number | null;
    lossChargeValue: number | null;
  } | null;
  agreementError: string | null;
  productTerms: ConsignmentPreviewProductTerms[];
}

export interface DistributionPartnerTerm {
  partnerId: string;
  partnerName: string;
  agreementError: string | null;
  agreementVersionNumber: number | null;
  sellingPrice: number;
  commissionBps: number;
  damageChargeValue: number;
  lossChargeValue: number;
  hasPartnerOverride: boolean;
}

export interface ProductDistributionPreview {
  product: {
    id: string;
    name: string;
    sku: string | null;
    unit: string;
    defaultSellingPrice: number;
    defaultCommissionBps: number;
    isActive: boolean;
  };
  consignmentDate: string;
  partnerTerms: DistributionPartnerTerm[];
}

export interface ConsignmentListFilter {
  partnerId?: string;
  status?: 'ALL' | ConsignmentStatus;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

async function resolvePartnerAgreementForDate(
  tx: AppDatabase | AppTransaction,
  workspaceId: string,
  partnerId: string,
  consignmentDate: string
): Promise<PartnerAgreementRecord> {
  const agreement = await tx
    .select()
    .from(partnerAgreements)
    .where(
      and(
        eq(partnerAgreements.workspaceId, workspaceId),
        eq(partnerAgreements.partnerId, partnerId),
        eq(partnerAgreements.status, 'ACTIVE')
      )
    )
    .get();

  if (!agreement) {
    throw new ValidationError(
      'Toko mitra belum memiliki kesepakatan aktif. Buat kesepakatan aktif terlebih dahulu.'
    );
  }

  if (!isEffectiveOnDate(consignmentDate, agreement.effectiveFrom, agreement.effectiveUntil)) {
    const untilText = agreement.effectiveUntil ? ` s.d. ${agreement.effectiveUntil}` : '';
    throw new ValidationError(
      `Tanggal penitipan (${consignmentDate}) di luar masa berlaku kesepakatan aktif v${agreement.versionNumber} (${agreement.effectiveFrom}${untilText}).`
    );
  }

  return agreement;
}

async function prepareSnapshotItems(
  tx: AppDatabase | AppTransaction,
  workspaceId: string,
  partnerId: string,
  consignmentDate: string,
  lines: ConsignmentLineInput[]
) {
  const partner = await tx
    .select()
    .from(partners)
    .where(and(eq(partners.id, partnerId), eq(partners.workspaceId, workspaceId)))
    .get();
  if (!partner) {
    throw new NotFoundError('Toko mitra tidak ditemukan.');
  }
  if (!partner.isActive) {
    throw new ValidationError(
      'Toko mitra sedang nonaktif. Aktifkan kembali sebelum mencatat penitipan.'
    );
  }

  const agreement = await resolvePartnerAgreementForDate(tx, workspaceId, partnerId, consignmentDate);

  const productIds = lines.map((l) => l.productId);
  const productRows = await tx
    .select()
    .from(products)
    .where(and(eq(products.workspaceId, workspaceId), inArray(products.id, productIds)))
    .all();

  const productMap = new Map(productRows.map((p) => [p.id, p]));

  const overrideRows = await tx
    .select()
    .from(partnerProducts)
    .where(
      and(
        eq(partnerProducts.workspaceId, workspaceId),
        eq(partnerProducts.partnerId, partnerId),
        eq(partnerProducts.isActive, true),
        inArray(partnerProducts.productId, productIds)
      )
    )
    .all();

  const overrideMap = new Map(overrideRows.map((o) => [o.productId, o]));

  const resolvedLines = lines.map((line) => {
    const product = productMap.get(line.productId);
    if (!product) {
      throw new NotFoundError('Salah satu produk tidak ditemukan.');
    }
    if (!product.isActive) {
      throw new ValidationError(
        `Produk "${product.name}" sedang nonaktif dan tidak dapat dititipkan.`
      );
    }

    const rawOverride = overrideMap.get(line.productId) ?? null;
    const effectiveOverride =
      rawOverride &&
      isEffectiveOnDate(consignmentDate, rawOverride.effectiveFrom, rawOverride.effectiveUntil)
        ? rawOverride
        : null;

    const snapshot = buildConsignmentItemSnapshot({
      product,
      agreement,
      partnerProduct: effectiveOverride,
    });

    return {
      product,
      quantity: line.quantity,
      lineNotes: line.lineNotes,
      ...snapshot,
    };
  });

  return { partner, agreement, resolvedLines };
}

export async function previewConsignmentTerms(
  db: AppDatabase,
  workspaceId: string,
  partnerId: string,
  consignmentDate: string
): Promise<ConsignmentTermsPreview> {
  const partner = await db
    .select()
    .from(partners)
    .where(and(eq(partners.id, partnerId), eq(partners.workspaceId, workspaceId)))
    .get();
  if (!partner) {
    throw new NotFoundError('Toko mitra tidak ditemukan.');
  }

  const agreement = await db
    .select()
    .from(partnerAgreements)
    .where(
      and(
        eq(partnerAgreements.workspaceId, workspaceId),
        eq(partnerAgreements.partnerId, partnerId),
        eq(partnerAgreements.status, 'ACTIVE')
      )
    )
    .get();

  let agreementError: string | null = null;
  if (!partner.isActive) {
    agreementError = 'Toko mitra sedang nonaktif.';
  } else if (!agreement) {
    agreementError =
      'Toko mitra belum memiliki kesepakatan aktif. Buat kesepakatan terlebih dahulu di menu Kesepakatan.';
  } else if (!isEffectiveOnDate(consignmentDate, agreement.effectiveFrom, agreement.effectiveUntil)) {
    const untilText = agreement.effectiveUntil ? ` s.d. ${agreement.effectiveUntil}` : '';
    agreementError = `Tanggal penitipan (${consignmentDate}) di luar masa berlaku kesepakatan aktif v${agreement.versionNumber} (${agreement.effectiveFrom}${untilText}).`;
  }

  const activeProducts = await db
    .select()
    .from(products)
    .where(and(eq(products.workspaceId, workspaceId), eq(products.isActive, true)))
    .orderBy(asc(products.name))
    .all();

  if (!agreement) {
    return {
      partnerId: partner.id,
      partnerName: partner.name,
      consignmentDate,
      agreement: null,
      agreementError,
      productTerms: [],
    };
  }

  const activeOverrides = await db
    .select()
    .from(partnerProducts)
    .where(
      and(
        eq(partnerProducts.workspaceId, workspaceId),
        eq(partnerProducts.partnerId, partnerId),
        eq(partnerProducts.isActive, true)
      )
    )
    .all();

  const overrideMap = new Map(activeOverrides.map((o) => [o.productId, o]));

  const productTerms: ConsignmentPreviewProductTerms[] = activeProducts.map((product) => {
    const rawOverride = overrideMap.get(product.id) ?? null;
    const effectiveOverride =
      rawOverride &&
      isEffectiveOnDate(consignmentDate, rawOverride.effectiveFrom, rawOverride.effectiveUntil)
        ? rawOverride
        : null;

    const snapshot = buildConsignmentItemSnapshot({
      product,
      agreement,
      partnerProduct: effectiveOverride,
    });

    return {
      productId: product.id,
      productName: product.name,
      productSku: product.sku,
      productUnit: product.unit,
      sellingPrice: snapshot.sellingPriceSnapshot,
      commissionBps: snapshot.commissionBpsSnapshot,
      damageChargeValue: snapshot.agreementSnapshot.damageChargeValue,
      lossChargeValue: snapshot.agreementSnapshot.lossChargeValue,
      hasPartnerOverride: effectiveOverride !== null,
    };
  });

  return {
    partnerId: partner.id,
    partnerName: partner.name,
    consignmentDate,
    agreement: {
      id: agreement.id,
      versionNumber: agreement.versionNumber,
      effectiveFrom: agreement.effectiveFrom,
      effectiveUntil: agreement.effectiveUntil,
      paymentMode: agreement.paymentMode,
      returnTerms: agreement.returnTerms,
      damageResponsibility: agreement.damageResponsibility,
      lossResponsibility: agreement.lossResponsibility,
      damageChargeValue: agreement.damageChargeValue,
      lossChargeValue: agreement.lossChargeValue,
    },
    agreementError,
    productTerms,
  };
}

export async function previewProductDistributionTerms(
  db: AppDatabase,
  workspaceId: string,
  productId: string,
  consignmentDate: string
): Promise<ProductDistributionPreview> {
  const product = await db
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.workspaceId, workspaceId)))
    .get();
  if (!product) {
    throw new NotFoundError('Produk tidak ditemukan.');
  }

  const [activePartners, activeAgreements, activeOverrides] = await Promise.all([
    db
      .select()
      .from(partners)
      .where(and(eq(partners.workspaceId, workspaceId), eq(partners.isActive, true)))
      .orderBy(asc(partners.name))
      .all(),
    db
      .select()
      .from(partnerAgreements)
      .where(and(eq(partnerAgreements.workspaceId, workspaceId), eq(partnerAgreements.status, 'ACTIVE')))
      .all(),
    db
      .select()
      .from(partnerProducts)
      .where(
        and(
          eq(partnerProducts.workspaceId, workspaceId),
          eq(partnerProducts.productId, productId),
          eq(partnerProducts.isActive, true)
        )
      )
      .all(),
  ]);

  const agreementByPartner = new Map(activeAgreements.map((a) => [a.partnerId, a]));
  const overrideByPartner = new Map(activeOverrides.map((o) => [o.partnerId, o]));

  const partnerTerms: DistributionPartnerTerm[] = activePartners.map((partner) => {
    const agreement = agreementByPartner.get(partner.id) ?? null;

    if (!agreement) {
      return {
        partnerId: partner.id,
        partnerName: partner.name,
        agreementError: 'Belum ada kesepakatan aktif',
        agreementVersionNumber: null,
        sellingPrice: product.defaultSellingPrice,
        commissionBps: product.defaultCommissionBps,
        damageChargeValue: 0,
        lossChargeValue: 0,
        hasPartnerOverride: false,
      };
    }

    let agreementError: string | null = null;
    if (!isEffectiveOnDate(consignmentDate, agreement.effectiveFrom, agreement.effectiveUntil)) {
      const untilText = agreement.effectiveUntil ? ` s.d. ${agreement.effectiveUntil}` : '';
      agreementError = `Tanggal di luar masa berlaku v${agreement.versionNumber} (${agreement.effectiveFrom}${untilText})`;
    }

    const rawOverride = overrideByPartner.get(partner.id) ?? null;
    const effectiveOverride =
      rawOverride &&
      isEffectiveOnDate(consignmentDate, rawOverride.effectiveFrom, rawOverride.effectiveUntil)
        ? rawOverride
        : null;

    const snapshot = buildConsignmentItemSnapshot({
      product,
      agreement,
      partnerProduct: effectiveOverride,
    });

    return {
      partnerId: partner.id,
      partnerName: partner.name,
      agreementError,
      agreementVersionNumber: agreement.versionNumber,
      sellingPrice: snapshot.sellingPriceSnapshot,
      commissionBps: snapshot.commissionBpsSnapshot,
      damageChargeValue: snapshot.agreementSnapshot.damageChargeValue,
      lossChargeValue: snapshot.agreementSnapshot.lossChargeValue,
      hasPartnerOverride: effectiveOverride !== null,
    };
  });

  return {
    product: {
      id: product.id,
      name: product.name,
      sku: product.sku,
      unit: product.unit,
      defaultSellingPrice: product.defaultSellingPrice,
      defaultCommissionBps: product.defaultCommissionBps,
      isActive: product.isActive,
    },
    consignmentDate,
    partnerTerms,
  };
}

export async function listConsignments(
  db: AppDatabase,
  workspaceId: string,
  filter: ConsignmentListFilter = {}
): Promise<ConsignmentListItem[]> {
  const conditions = [eq(consignments.workspaceId, workspaceId)];

  if (filter.partnerId) {
    conditions.push(eq(consignments.partnerId, filter.partnerId));
  }
  if (filter.status && filter.status !== 'ALL') {
    conditions.push(eq(consignments.status, filter.status));
  }
  if (filter.dateFrom) {
    conditions.push(gte(consignments.consignmentDate, filter.dateFrom));
  }
  if (filter.dateTo) {
    conditions.push(lte(consignments.consignmentDate, filter.dateTo));
  }
  const term = filter.search?.trim();
  if (term) {
    const pattern = `%${term}%`;
    const searchOr = or(
      like(consignments.referenceNumber, pattern),
      like(partners.name, pattern),
      like(consignments.notes, pattern)
    );
    if (searchOr) conditions.push(searchOr);
  }

  const headerRows = await db
    .select({
      id: consignments.id,
      partnerId: consignments.partnerId,
      partnerName: partners.name,
      referenceNumber: consignments.referenceNumber,
      consignmentDate: consignments.consignmentDate,
      status: consignments.status,
      notes: consignments.notes,
      confirmedAt: consignments.confirmedAt,
      reversedAt: consignments.reversedAt,
      createdAt: consignments.createdAt,
    })
    .from(consignments)
    .innerJoin(partners, eq(consignments.partnerId, partners.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(consignments.consignmentDate), desc(consignments.createdAt))
    .all();

  if (headerRows.length === 0) {
    return [];
  }

  const ids = headerRows.map((h) => h.id);
  const itemRows = await db
    .select()
    .from(consignmentItems)
    .where(inArray(consignmentItems.consignmentId, ids))
    .all();

  const itemsByConsignment = new Map<string, typeof itemRows>();
  for (const item of itemRows) {
    const list = itemsByConsignment.get(item.consignmentId) ?? [];
    list.push(item);
    itemsByConsignment.set(item.consignmentId, list);
  }

  return headerRows.map((header) => {
    const items = itemsByConsignment.get(header.id) ?? [];
    let totalQuantity = 0;
    let estimatedGrossTotal = 0;
    let estimatedCommissionTotal = 0;
    let estimatedNetTotal = 0;

    for (const item of items) {
      const summary = computeConsignmentLineSummary({
        quantity: item.quantity,
        sellingPriceSnapshot: item.sellingPriceSnapshot,
        commissionBpsSnapshot: item.commissionBpsSnapshot,
      });
      totalQuantity += item.quantity;
      estimatedGrossTotal += summary.grossValue;
      estimatedCommissionTotal += summary.estimatedCommission;
      estimatedNetTotal += summary.estimatedNetValue;
    }

    return {
      ...header,
      itemCount: items.length,
      totalQuantity,
      estimatedGrossTotal,
      estimatedCommissionTotal,
      estimatedNetTotal,
    };
  });
}

export async function getConsignmentDetail(
  db: AppDatabase,
  workspaceId: string,
  id: string
): Promise<ConsignmentDetailView> {
  const row = await db
    .select({
      consignment: consignments,
      partner: {
        id: partners.id,
        name: partners.name,
        address: partners.address,
        whatsappNumber: partners.whatsappNumber,
        isActive: partners.isActive,
      },
    })
    .from(consignments)
    .innerJoin(partners, eq(consignments.partnerId, partners.id))
    .where(and(eq(consignments.id, id), eq(consignments.workspaceId, workspaceId)))
    .get();

  if (!row) {
    throw new NotFoundError('Transaksi penitipan tidak ditemukan.');
  }

  const rawItems = await db
    .select({
      item: consignmentItems,
      productName: products.name,
      productSku: products.sku,
      productUnit: products.unit,
    })
    .from(consignmentItems)
    .innerJoin(products, eq(consignmentItems.productId, products.id))
    .where(eq(consignmentItems.consignmentId, id))
    .orderBy(asc(products.name))
    .all();

  let totalQuantity = 0;
  let estimatedGrossTotal = 0;
  let estimatedCommissionTotal = 0;
  let estimatedNetTotal = 0;

  const items: ConsignmentDetailItem[] = rawItems.map(({ item, productName, productSku, productUnit }) => {
    const parsedSnapshot = parseAgreementSnapshot(item.agreementSnapshot);
    const summary = computeConsignmentLineSummary({
      quantity: item.quantity,
      sellingPriceSnapshot: item.sellingPriceSnapshot,
      commissionBpsSnapshot: item.commissionBpsSnapshot,
    });

    totalQuantity += item.quantity;
    estimatedGrossTotal += summary.grossValue;
    estimatedCommissionTotal += summary.estimatedCommission;
    estimatedNetTotal += summary.estimatedNetValue;

    return {
      id: item.id,
      productId: item.productId,
      productName: parsedSnapshot.productNameSnapshot || productName,
      productSku: parsedSnapshot.productSkuSnapshot ?? productSku,
      productUnit: parsedSnapshot.productUnitSnapshot || productUnit,
      quantity: item.quantity,
      sellingPriceSnapshot: item.sellingPriceSnapshot,
      commissionBpsSnapshot: item.commissionBpsSnapshot,
      agreementSnapshot: parsedSnapshot,
      lineNotes: item.lineNotes,
      estimatedGross: summary.grossValue,
      estimatedCommission: summary.estimatedCommission,
      estimatedNet: summary.estimatedNetValue,
    };
  });

  const ledgerEntries = await listLedgerBySource(db, workspaceId, id);

  return {
    consignment: row.consignment,
    partner: row.partner,
    items,
    totals: {
      totalQuantity,
      estimatedGrossTotal,
      estimatedCommissionTotal,
      estimatedNetTotal,
    },
    ledgerEntries,
  };
}

async function insertConsignmentInTx(
  tx: AppTransaction,
  workspaceId: string,
  userId: string,
  input: CreateConsignmentInput,
  now: string
): Promise<string> {
  const id = randomUUID();
  const { resolvedLines } = await prepareSnapshotItems(
    tx,
    workspaceId,
    input.partnerId,
    input.consignmentDate,
    input.items
  );

  const referenceNumber = input.confirmImmediately
    ? await nextDocumentNumber(tx, workspaceId, 'TTP')
    : null;

  await tx
    .insert(consignments)
    .values({
      id,
      workspaceId,
      partnerId: input.partnerId,
      referenceNumber,
      consignmentDate: input.consignmentDate,
      status: input.confirmImmediately ? 'CONFIRMED' : 'DRAFT',
      notes: input.notes,
      reversalReason: null,
      confirmedAt: input.confirmImmediately ? now : null,
      reversedAt: null,
      createdBy: userId,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  for (const line of resolvedLines) {
    await tx
      .insert(consignmentItems)
      .values({
        id: randomUUID(),
        consignmentId: id,
        productId: line.product.id,
        quantity: line.quantity,
        sellingPriceSnapshot: line.sellingPriceSnapshot,
        commissionBpsSnapshot: line.commissionBpsSnapshot,
        agreementSnapshot: JSON.stringify(line.agreementSnapshot),
        lineNotes: line.lineNotes,
      })
      .run();

    if (input.confirmImmediately) {
      await appendStockMovement(tx, {
        workspaceId,
        partnerId: input.partnerId,
        productId: line.product.id,
        sourceType: 'CONSIGNMENT',
        sourceId: id,
        locationFrom: 'PRODUCER',
        locationTo: 'PARTNER',
        quantity: line.quantity,
        occurredAt: now,
        createdBy: userId,
        notes: `Penitipan ${referenceNumber}`,
      });
    }
  }

  await recordAudit(tx, {
    workspaceId,
    userId,
    action: input.confirmImmediately
      ? 'CONSIGNMENT_CREATED_CONFIRMED'
      : 'CONSIGNMENT_DRAFT_CREATED',
    entityType: 'consignments',
    entityId: id,
    afterData: {
      partnerId: input.partnerId,
      referenceNumber,
      consignmentDate: input.consignmentDate,
      status: input.confirmImmediately ? 'CONFIRMED' : 'DRAFT',
      itemCount: resolvedLines.length,
      totalQuantity: resolvedLines.reduce((sum, l) => sum + l.quantity, 0),
    },
  });

  return id;
}

export async function createConsignment(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: CreateConsignmentInput
): Promise<ConsignmentDetailView> {
  const now = nowUtcIso();
  const id = await runWriteTransaction(db, async (tx) => {
    await assertCanCreateConsignments(tx, workspaceId, 1);
    return insertConsignmentInTx(tx, workspaceId, userId, input, now);
  });
  return getConsignmentDetail(db, workspaceId, id);
}

export async function createBatchConsignments(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: CreateBatchConsignmentsInput
): Promise<ConsignmentDetailView[]> {
  const now = nowUtcIso();
  const createdIds = await runWriteTransaction(db, async (tx) => {
    await assertCanCreateConsignments(tx, workspaceId, input.allocations.length);
    const ids: string[] = [];
    for (const alloc of input.allocations) {
      const id = await insertConsignmentInTx(
        tx,
        workspaceId,
        userId,
        {
          partnerId: alloc.partnerId,
          consignmentDate: input.consignmentDate,
          notes: input.notes,
          confirmImmediately: input.confirmImmediately,
          items: [
            {
              productId: input.productId,
              quantity: alloc.quantity,
              lineNotes: alloc.lineNotes,
            },
          ],
        },
        now
      );
      ids.push(id);
    }
    return ids;
  });

  return Promise.all(createdIds.map((id) => getConsignmentDetail(db, workspaceId, id)));
}

export async function updateDraftConsignment(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  input: ConsignmentFormInput
): Promise<ConsignmentDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(consignments)
      .where(and(eq(consignments.id, id), eq(consignments.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Transaksi penitipan tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new ConflictError(
        'Hanya penitipan berstatus Draft yang dapat diubah. Transaksi final harus dikoreksi melalui pembalikan.'
      );
    }

    const { resolvedLines } = await prepareSnapshotItems(
      tx,
      workspaceId,
      input.partnerId,
      input.consignmentDate,
      input.items
    );

    const prevItems = await tx
      .select()
      .from(consignmentItems)
      .where(eq(consignmentItems.consignmentId, id))
      .all();

    await tx
      .update(consignments)
      .set({
        partnerId: input.partnerId,
        consignmentDate: input.consignmentDate,
        notes: input.notes,
        updatedAt: now,
      })
      .where(and(eq(consignments.id, id), eq(consignments.workspaceId, workspaceId)))
      .run();

    await tx.delete(consignmentItems).where(eq(consignmentItems.consignmentId, id)).run();

    for (const line of resolvedLines) {
      await tx
        .insert(consignmentItems)
        .values({
          id: randomUUID(),
          consignmentId: id,
          productId: line.product.id,
          quantity: line.quantity,
          sellingPriceSnapshot: line.sellingPriceSnapshot,
          commissionBpsSnapshot: line.commissionBpsSnapshot,
          agreementSnapshot: JSON.stringify(line.agreementSnapshot),
          lineNotes: line.lineNotes,
        })
        .run();
    }

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'CONSIGNMENT_DRAFT_UPDATED',
      entityType: 'consignments',
      entityId: id,
      beforeData: {
        partnerId: existing.partnerId,
        consignmentDate: existing.consignmentDate,
        itemCount: prevItems.length,
      },
      afterData: {
        partnerId: input.partnerId,
        consignmentDate: input.consignmentDate,
        itemCount: resolvedLines.length,
        totalQuantity: resolvedLines.reduce((sum, l) => sum + l.quantity, 0),
      },
    });
  });

  return getConsignmentDetail(db, workspaceId, id);
}

export async function confirmConsignment(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string
): Promise<ConsignmentDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(consignments)
      .where(and(eq(consignments.id, id), eq(consignments.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Transaksi penitipan tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new ConflictError('Hanya penitipan berstatus Draft yang dapat dikonfirmasi.');
    }

    const draftItems = await tx
      .select()
      .from(consignmentItems)
      .where(eq(consignmentItems.consignmentId, id))
      .all();

    if (draftItems.length === 0) {
      throw new ValidationError('Penitipan tidak memiliki item produk untuk dikonfirmasi.');
    }

    // Refresh snapshots at confirmation time so final snapshots reflect effective agreement & pricing.
    const { resolvedLines } = await prepareSnapshotItems(
      tx,
      workspaceId,
      existing.partnerId,
      existing.consignmentDate,
      draftItems.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        lineNotes: item.lineNotes,
      }))
    );

    const referenceNumber = await nextDocumentNumber(tx, workspaceId, 'TTP');

    await tx
      .update(consignments)
      .set({
        referenceNumber,
        status: 'CONFIRMED',
        confirmedAt: now,
        updatedAt: now,
      })
      .where(and(eq(consignments.id, id), eq(consignments.workspaceId, workspaceId)))
      .run();

    await tx.delete(consignmentItems).where(eq(consignmentItems.consignmentId, id)).run();

    for (const line of resolvedLines) {
      await tx
        .insert(consignmentItems)
        .values({
          id: randomUUID(),
          consignmentId: id,
          productId: line.product.id,
          quantity: line.quantity,
          sellingPriceSnapshot: line.sellingPriceSnapshot,
          commissionBpsSnapshot: line.commissionBpsSnapshot,
          agreementSnapshot: JSON.stringify(line.agreementSnapshot),
          lineNotes: line.lineNotes,
        })
        .run();

      await appendStockMovement(tx, {
        workspaceId,
        partnerId: existing.partnerId,
        productId: line.product.id,
        sourceType: 'CONSIGNMENT',
        sourceId: id,
        locationFrom: 'PRODUCER',
        locationTo: 'PARTNER',
        quantity: line.quantity,
        occurredAt: now,
        createdBy: userId,
        notes: `Penitipan ${referenceNumber}`,
      });
    }

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'CONSIGNMENT_CONFIRMED',
      entityType: 'consignments',
      entityId: id,
      beforeData: { status: 'DRAFT' },
      afterData: {
        status: 'CONFIRMED',
        referenceNumber,
        itemCount: resolvedLines.length,
        totalQuantity: resolvedLines.reduce((sum, l) => sum + l.quantity, 0),
      },
    });
  });

  return getConsignmentDetail(db, workspaceId, id);
}

export async function cancelDraftConsignment(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string
): Promise<ConsignmentDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(consignments)
      .where(and(eq(consignments.id, id), eq(consignments.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Transaksi penitipan tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new ConflictError(
        'Hanya penitipan berstatus Draft yang dapat dibatalkan. Gunakan pembalikan untuk transaksi final.'
      );
    }

    await tx
      .update(consignments)
      .set({
        status: 'CANCELLED',
        updatedAt: now,
      })
      .where(and(eq(consignments.id, id), eq(consignments.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'CONSIGNMENT_DRAFT_CANCELLED',
      entityType: 'consignments',
      entityId: id,
      beforeData: { status: 'DRAFT' },
      afterData: { status: 'CANCELLED' },
    });
  });

  return getConsignmentDetail(db, workspaceId, id);
}

export async function reverseConsignment(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  input: ReverseConsignmentInput
): Promise<ConsignmentDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(consignments)
      .where(and(eq(consignments.id, id), eq(consignments.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Transaksi penitipan tidak ditemukan.');
    }
    if (existing.status !== 'CONFIRMED') {
      throw new ConflictError('Hanya penitipan berstatus Terkonfirmasi yang dapat dibalikkan.');
    }

    const items = await tx
      .select({
        item: consignmentItems,
        productName: products.name,
      })
      .from(consignmentItems)
      .innerJoin(products, eq(consignmentItems.productId, products.id))
      .where(eq(consignmentItems.consignmentId, id))
      .all();

    // Ensure partner stock cannot go negative when reversing a consignment
    for (const { item, productName } of items) {
      const availableAtPartner = await getPartnerProductStock(
        tx,
        workspaceId,
        existing.partnerId,
        item.productId
      );
      if (availableAtPartner < item.quantity) {
        throw new ConflictError(
          `Tidak dapat membalikkan penitipan: stok "${productName}" di toko mitra tersisa ${availableAtPartner}, kurang dari jumlah penitipan (${item.quantity}).`
        );
      }
    }

    await tx
      .update(consignments)
      .set({
        status: 'REVERSED',
        reversalReason: input.reason,
        reversedAt: now,
        updatedAt: now,
      })
      .where(and(eq(consignments.id, id), eq(consignments.workspaceId, workspaceId)))
      .run();

    for (const { item } of items) {
      await appendStockMovement(tx, {
        workspaceId,
        partnerId: existing.partnerId,
        productId: item.productId,
        sourceType: 'CONSIGNMENT_REVERSAL',
        sourceId: id,
        locationFrom: 'PARTNER',
        locationTo: 'PRODUCER',
        quantity: item.quantity,
        occurredAt: now,
        createdBy: userId,
        notes: `Pembalikan ${existing.referenceNumber ?? id}: ${input.reason}`,
      });
    }

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'CONSIGNMENT_REVERSED',
      entityType: 'consignments',
      entityId: id,
      beforeData: {
        status: 'CONFIRMED',
        referenceNumber: existing.referenceNumber,
      },
      afterData: {
        status: 'REVERSED',
        referenceNumber: existing.referenceNumber,
      },
      reason: input.reason,
    });
  });

  return getConsignmentDetail(db, workspaceId, id);
}
