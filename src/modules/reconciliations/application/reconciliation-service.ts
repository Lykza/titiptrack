import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase, type AppTransaction } from '@/db';
import {
  consignmentItems,
  consignments,
  invoiceReconciliations,
  partnerAgreements,
  partnerProducts,
  partners,
  products,
  reconciliationItems,
  reconciliations,
  returnRecords,
  stockLedger,
  type ReconciliationItemRecord,
  type ReconciliationRecord,
  type ReturnRecord,
  type StockLedgerRecord,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { nextDocumentNumber } from '@/lib/sequence';
import { resolveEffectiveTerms } from '@/modules/agreements/domain/terms-resolver';
import { recordAudit } from '@/modules/audit/application/audit-service';
import {
  isEffectiveOnDate,
  parseAgreementSnapshot,
} from '@/modules/consignments/domain/snapshot';
import {
  appendStockMovement,
  getPartnerProductStock,
  listLedgerBySource,
} from '@/modules/inventory/application/ledger-service';
import { calculateReconciliationLine } from '../domain/calculator';
import type {
  CreateReconciliationInput,
  ReconciliationFormInput,
  ReconciliationLineInput,
  ReverseReconciliationInput,
} from '../domain/validation';

export type ReconciliationStatus = ReconciliationRecord['status'];

export interface PreparedReconciliationItem {
  productId: string;
  productName: string;
  productSku: string | null;
  productUnit: string;
  availableQuantity: number;
  sellingPriceSnapshot: number;
  commissionBpsSnapshot: number;
  damageResponsibility: 'PARTNER' | 'PRODUCER';
  lossResponsibility: 'PARTNER' | 'PRODUCER';
  damageChargeSnapshot: number;
  lossChargeSnapshot: number;
  sourceLabel: string;
}

export interface ReconciliationPrepareResult {
  partnerId: string;
  partnerName: string;
  periodEnd: string;
  items: PreparedReconciliationItem[];
}

export interface ReconciliationListItem {
  id: string;
  partnerId: string;
  partnerName: string;
  referenceNumber: string | null;
  periodStart: string;
  periodEnd: string;
  status: ReconciliationStatus;
  finalizedAt: string | null;
  reversedAt: string | null;
  createdAt: string;
  itemCount: number;
  totalSoldQuantity: number;
  totalReturnedQuantity: number;
  totalDamagedQuantity: number;
  totalLostQuantity: number;
  totalNetSales: number;
  totalCharges: number;
  totalObligation: number;
}

export interface ReconciliationDetailItem extends ReconciliationItemRecord {
  productName: string;
  productSku: string | null;
  productUnit: string;
  totalObligation: number;
}

export interface ReconciliationDetailView {
  reconciliation: ReconciliationRecord;
  partner: {
    id: string;
    name: string;
    address: string;
    whatsappNumber: string;
    isActive: boolean;
  };
  items: ReconciliationDetailItem[];
  totals: {
    totalAvailableQuantity: number;
    totalPhysicalRemaining: number;
    totalReturnedQuantity: number;
    totalDamagedQuantity: number;
    totalLostQuantity: number;
    totalSoldQuantity: number;
    totalGrossSales: number;
    totalCommissionAmount: number;
    totalNetSales: number;
    totalDamageCharge: number;
    totalLossCharge: number;
    totalObligation: number;
  };
  returns: ReturnRecord[];
  ledgerEntries: StockLedgerRecord[];
}

export interface ReconciliationListFilter {
  partnerId?: string;
  status?: 'ALL' | ReconciliationStatus;
  dateFrom?: string;
  dateTo?: string;
}

interface ResolvedReconciliationTerms {
  sellingPriceSnapshot: number;
  commissionBpsSnapshot: number;
  damageResponsibility: 'PARTNER' | 'PRODUCER';
  lossResponsibility: 'PARTNER' | 'PRODUCER';
  damageChargeSnapshot: number;
  lossChargeSnapshot: number;
  sourceLabel: string;
}

async function resolveReconciliationTerms(
  tx: AppDatabase | AppTransaction,
  workspaceId: string,
  partnerId: string,
  productId: string,
  periodEnd: string
): Promise<ResolvedReconciliationTerms> {
  // Prefer latest confirmed consignment snapshot on or before periodEnd
  const latestConsignmentItem = await tx
    .select({
      sellingPriceSnapshot: consignmentItems.sellingPriceSnapshot,
      commissionBpsSnapshot: consignmentItems.commissionBpsSnapshot,
      agreementSnapshot: consignmentItems.agreementSnapshot,
      referenceNumber: consignments.referenceNumber,
    })
    .from(consignmentItems)
    .innerJoin(consignments, eq(consignmentItems.consignmentId, consignments.id))
    .where(
      and(
        eq(consignments.workspaceId, workspaceId),
        eq(consignments.partnerId, partnerId),
        eq(consignmentItems.productId, productId),
        eq(consignments.status, 'CONFIRMED'),
        lte(consignments.consignmentDate, periodEnd)
      )
    )
    .orderBy(desc(consignments.consignmentDate), desc(consignments.confirmedAt))
    .limit(1)
    .get();

  if (latestConsignmentItem) {
    const parsed = parseAgreementSnapshot(latestConsignmentItem.agreementSnapshot);
    return {
      sellingPriceSnapshot: latestConsignmentItem.sellingPriceSnapshot,
      commissionBpsSnapshot: latestConsignmentItem.commissionBpsSnapshot,
      damageResponsibility: parsed.damageResponsibility,
      lossResponsibility: parsed.lossResponsibility,
      damageChargeSnapshot: parsed.damageChargeValue,
      lossChargeSnapshot: parsed.lossChargeValue,
      sourceLabel: `Snapshot ${latestConsignmentItem.referenceNumber ?? 'Penitipan'} (v${parsed.agreementVersionNumber})`,
    };
  }

  // Fallback to current active agreement & product defaults (e.g. stock added via adjustment)
  const product = await tx
    .select()
    .from(products)
    .where(and(eq(products.id, productId), eq(products.workspaceId, workspaceId)))
    .get();
  if (!product) {
    throw new NotFoundError('Produk tidak ditemukan.');
  }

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
      `Toko mitra belum memiliki kesepakatan aktif maupun histori penitipan untuk produk "${product.name}".`
    );
  }

  const rawOverride = await tx
    .select()
    .from(partnerProducts)
    .where(
      and(
        eq(partnerProducts.workspaceId, workspaceId),
        eq(partnerProducts.partnerId, partnerId),
        eq(partnerProducts.productId, productId),
        eq(partnerProducts.isActive, true)
      )
    )
    .get();

  const effectiveOverride =
    rawOverride &&
    isEffectiveOnDate(periodEnd, rawOverride.effectiveFrom, rawOverride.effectiveUntil)
      ? rawOverride
      : null;

  const resolved = resolveEffectiveTerms({
    product,
    agreement,
    partnerProduct: effectiveOverride,
  });

  return {
    sellingPriceSnapshot: resolved.sellingPrice,
    commissionBpsSnapshot: resolved.commissionBps,
    damageResponsibility: resolved.damageResponsibility,
    lossResponsibility: resolved.lossResponsibility,
    damageChargeSnapshot: resolved.damageChargeValue,
    lossChargeSnapshot: resolved.lossChargeValue,
    sourceLabel: `Kesepakatan Aktif (v${agreement.versionNumber})`,
  };
}

export async function prepareReconciliation(
  db: AppDatabase,
  workspaceId: string,
  partnerId: string,
  periodEnd: string
): Promise<ReconciliationPrepareResult> {
  const partner = await db
    .select()
    .from(partners)
    .where(and(eq(partners.id, partnerId), eq(partners.workspaceId, workspaceId)))
    .get();
  if (!partner) {
    throw new NotFoundError('Toko mitra tidak ditemukan.');
  }

  const stockRows = await db
    .select({
      productId: products.id,
      productName: products.name,
      productSku: products.sku,
      productUnit: products.unit,
      availableQuantity: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PARTNER' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'PARTNER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
    })
    .from(stockLedger)
    .innerJoin(products, eq(stockLedger.productId, products.id))
    .where(and(eq(stockLedger.workspaceId, workspaceId), eq(stockLedger.partnerId, partnerId)))
    .groupBy(products.id, products.name, products.sku, products.unit)
    .orderBy(asc(products.name))
    .all();

  const nonZeroRows = stockRows
    .map((r) => ({ ...r, availableQuantity: Number(r.availableQuantity) }))
    .filter((r) => r.availableQuantity > 0);

  const items: PreparedReconciliationItem[] = [];
  for (const row of nonZeroRows) {
    const terms = await resolveReconciliationTerms(db, workspaceId, partnerId, row.productId, periodEnd);
    items.push({
      productId: row.productId,
      productName: row.productName,
      productSku: row.productSku,
      productUnit: row.productUnit,
      availableQuantity: row.availableQuantity,
      ...terms,
    });
  }

  return {
    partnerId: partner.id,
    partnerName: partner.name,
    periodEnd,
    items,
  };
}

async function buildCalculatedLines(
  tx: AppDatabase | AppTransaction,
  workspaceId: string,
  partnerId: string,
  periodEnd: string,
  lines: ReconciliationLineInput[]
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
      'Toko mitra sedang nonaktif. Aktifkan kembali sebelum membuat rekonsiliasi.'
    );
  }

  const productIds = lines.map((l) => l.productId);
  const productRows = await tx
    .select()
    .from(products)
    .where(and(eq(products.workspaceId, workspaceId), inArray(products.id, productIds)))
    .all();
  const productMap = new Map(productRows.map((p) => [p.id, p]));

  const calculated = [];
  for (const line of lines) {
    const product = productMap.get(line.productId);
    if (!product) {
      throw new NotFoundError('Salah satu produk pada rekonsiliasi tidak ditemukan.');
    }

    const availableQuantity = await getPartnerProductStock(tx, workspaceId, partnerId, line.productId);
    if (availableQuantity <= 0) {
      throw new ValidationError(
        `Stok tersedia untuk produk "${product.name}" di toko mitra adalah 0.`
      );
    }

    const terms = await resolveReconciliationTerms(tx, workspaceId, partnerId, line.productId, periodEnd);
    const calc = calculateReconciliationLine({
      availableQuantity,
      physicalRemaining: line.physicalRemaining,
      returnedQuantity: line.returnedQuantity,
      damagedQuantity: line.damagedQuantity,
      lostQuantity: line.lostQuantity,
      sellingPriceSnapshot: terms.sellingPriceSnapshot,
      commissionBpsSnapshot: terms.commissionBpsSnapshot,
      damageResponsibility: terms.damageResponsibility,
      lossResponsibility: terms.lossResponsibility,
      damageChargeSnapshot: terms.damageChargeSnapshot,
      lossChargeSnapshot: terms.lossChargeSnapshot,
    });

    calculated.push({
      product,
      line,
      availableQuantity,
      terms,
      calc,
    });
  }

  return calculated;
}

export async function listReconciliations(
  db: AppDatabase,
  workspaceId: string,
  filter: ReconciliationListFilter = {}
): Promise<ReconciliationListItem[]> {
  const conditions = [eq(reconciliations.workspaceId, workspaceId)];
  if (filter.partnerId) {
    conditions.push(eq(reconciliations.partnerId, filter.partnerId));
  }
  if (filter.status && filter.status !== 'ALL') {
    conditions.push(eq(reconciliations.status, filter.status));
  }
  if (filter.dateFrom) {
    conditions.push(gte(reconciliations.periodEnd, filter.dateFrom));
  }
  if (filter.dateTo) {
    conditions.push(lte(reconciliations.periodStart, filter.dateTo));
  }

  const headers = await db
    .select({
      id: reconciliations.id,
      partnerId: reconciliations.partnerId,
      partnerName: partners.name,
      referenceNumber: reconciliations.referenceNumber,
      periodStart: reconciliations.periodStart,
      periodEnd: reconciliations.periodEnd,
      status: reconciliations.status,
      finalizedAt: reconciliations.finalizedAt,
      reversedAt: reconciliations.reversedAt,
      createdAt: reconciliations.createdAt,
    })
    .from(reconciliations)
    .innerJoin(partners, eq(reconciliations.partnerId, partners.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(reconciliations.periodEnd), desc(reconciliations.createdAt))
    .all();

  if (headers.length === 0) return [];

  const recIds = headers.map((h) => h.id);
  const allItems = await db
    .select()
    .from(reconciliationItems)
    .where(inArray(reconciliationItems.reconciliationId, recIds))
    .all();

  const itemsMap = new Map<string, typeof allItems>();
  for (const item of allItems) {
    const arr = itemsMap.get(item.reconciliationId) ?? [];
    arr.push(item);
    itemsMap.set(item.reconciliationId, arr);
  }

  return headers.map((h) => {
    const items = itemsMap.get(h.id) ?? [];
    let totalSoldQuantity = 0;
    let totalReturnedQuantity = 0;
    let totalDamagedQuantity = 0;
    let totalLostQuantity = 0;
    let totalNetSales = 0;
    let totalCharges = 0;

    for (const item of items) {
      totalSoldQuantity += item.soldQuantity;
      totalReturnedQuantity += item.returnedQuantity;
      totalDamagedQuantity += item.damagedQuantity;
      totalLostQuantity += item.lostQuantity;
      totalNetSales += item.netSales;
      totalCharges += item.damageChargeTotal + item.lossChargeTotal;
    }

    return {
      ...h,
      itemCount: items.length,
      totalSoldQuantity,
      totalReturnedQuantity,
      totalDamagedQuantity,
      totalLostQuantity,
      totalNetSales,
      totalCharges,
      totalObligation: totalNetSales + totalCharges,
    };
  });
}

export async function getReconciliationDetail(
  db: AppDatabase,
  workspaceId: string,
  id: string
): Promise<ReconciliationDetailView> {
  const row = await db
    .select({
      reconciliation: reconciliations,
      partner: {
        id: partners.id,
        name: partners.name,
        address: partners.address,
        whatsappNumber: partners.whatsappNumber,
        isActive: partners.isActive,
      },
    })
    .from(reconciliations)
    .innerJoin(partners, eq(reconciliations.partnerId, partners.id))
    .where(and(eq(reconciliations.id, id), eq(reconciliations.workspaceId, workspaceId)))
    .get();

  if (!row) {
    throw new NotFoundError('Rekonsiliasi tidak ditemukan.');
  }

  const rawItems = await db
    .select({
      item: reconciliationItems,
      productName: products.name,
      productSku: products.sku,
      productUnit: products.unit,
    })
    .from(reconciliationItems)
    .innerJoin(products, eq(reconciliationItems.productId, products.id))
    .where(eq(reconciliationItems.reconciliationId, id))
    .orderBy(asc(products.name))
    .all();

  const items: ReconciliationDetailItem[] = rawItems.map(
    ({ item, productName, productSku, productUnit }) => ({
      ...item,
      productName,
      productSku,
      productUnit,
      totalObligation: item.netSales + item.damageChargeTotal + item.lossChargeTotal,
    })
  );

  const totals = items.reduce(
    (acc, item) => ({
      totalAvailableQuantity: acc.totalAvailableQuantity + item.availableQuantity,
      totalPhysicalRemaining: acc.totalPhysicalRemaining + item.physicalRemaining,
      totalReturnedQuantity: acc.totalReturnedQuantity + item.returnedQuantity,
      totalDamagedQuantity: acc.totalDamagedQuantity + item.damagedQuantity,
      totalLostQuantity: acc.totalLostQuantity + item.lostQuantity,
      totalSoldQuantity: acc.totalSoldQuantity + item.soldQuantity,
      totalGrossSales: acc.totalGrossSales + item.grossSales,
      totalCommissionAmount: acc.totalCommissionAmount + item.commissionAmount,
      totalNetSales: acc.totalNetSales + item.netSales,
      totalDamageCharge: acc.totalDamageCharge + item.damageChargeTotal,
      totalLossCharge: acc.totalLossCharge + item.lossChargeTotal,
      totalObligation: acc.totalObligation + item.totalObligation,
    }),
    {
      totalAvailableQuantity: 0,
      totalPhysicalRemaining: 0,
      totalReturnedQuantity: 0,
      totalDamagedQuantity: 0,
      totalLostQuantity: 0,
      totalSoldQuantity: 0,
      totalGrossSales: 0,
      totalCommissionAmount: 0,
      totalNetSales: 0,
      totalDamageCharge: 0,
      totalLossCharge: 0,
      totalObligation: 0,
    }
  );

  const itemIds = items.map((i) => i.id);
  const returns =
    itemIds.length > 0
      ? await db
          .select()
          .from(returnRecords)
          .where(inArray(returnRecords.reconciliationItemId, itemIds))
          .all()
      : [];

  const ledgerEntries = await listLedgerBySource(db, workspaceId, id);

  return {
    reconciliation: row.reconciliation,
    partner: row.partner,
    items,
    totals,
    returns,
    ledgerEntries,
  };
}

async function applyFinalizationMovements(
  tx: AppTransaction,
  params: {
    workspaceId: string;
    reconciliationId: string;
    referenceNumber: string;
    partnerId: string;
    userId: string;
    now: string;
    lines: Awaited<ReturnType<typeof buildCalculatedLines>>;
  }
) {
  const { workspaceId, reconciliationId, referenceNumber, partnerId, userId, now, lines } = params;

  for (const entry of lines) {
    const itemId = randomUUID();
    await tx
      .insert(reconciliationItems)
      .values({
        id: itemId,
        reconciliationId,
        productId: entry.product.id,
        availableQuantity: entry.availableQuantity,
        physicalRemaining: entry.line.physicalRemaining,
        returnedQuantity: entry.line.returnedQuantity,
        damagedQuantity: entry.line.damagedQuantity,
        lostQuantity: entry.line.lostQuantity,
        soldQuantity: entry.calc.soldQuantity,
        sellingPriceSnapshot: entry.terms.sellingPriceSnapshot,
        commissionBpsSnapshot: entry.terms.commissionBpsSnapshot,
        grossSales: entry.calc.grossSales,
        commissionAmount: entry.calc.commissionAmount,
        netSales: entry.calc.netSales,
        damageResponsibility: entry.terms.damageResponsibility,
        lossResponsibility: entry.terms.lossResponsibility,
        damageChargeSnapshot: entry.terms.damageChargeSnapshot,
        lossChargeSnapshot: entry.terms.lossChargeSnapshot,
        damageChargeTotal: entry.calc.damageChargeTotal,
        lossChargeTotal: entry.calc.lossChargeTotal,
        returnCondition: entry.line.returnCondition,
        lineNotes: entry.line.lineNotes,
      })
      .run();

    if (entry.calc.soldQuantity > 0) {
      await appendStockMovement(tx, {
        workspaceId,
        partnerId,
        productId: entry.product.id,
        sourceType: 'RECONCILIATION_SALE',
        sourceId: reconciliationId,
        locationFrom: 'PARTNER',
        locationTo: null,
        quantity: entry.calc.soldQuantity,
        occurredAt: now,
        createdBy: userId,
        notes: `Terjual (${referenceNumber})`,
      });
    }

    if (entry.line.damagedQuantity > 0) {
      await appendStockMovement(tx, {
        workspaceId,
        partnerId,
        productId: entry.product.id,
        sourceType: 'RECONCILIATION_DAMAGED',
        sourceId: reconciliationId,
        locationFrom: 'PARTNER',
        locationTo: null,
        quantity: entry.line.damagedQuantity,
        occurredAt: now,
        createdBy: userId,
        notes: `Rusak (${referenceNumber})`,
      });
    }

    if (entry.line.lostQuantity > 0) {
      await appendStockMovement(tx, {
        workspaceId,
        partnerId,
        productId: entry.product.id,
        sourceType: 'RECONCILIATION_LOST',
        sourceId: reconciliationId,
        locationFrom: 'PARTNER',
        locationTo: null,
        quantity: entry.line.lostQuantity,
        occurredAt: now,
        createdBy: userId,
        notes: `Hilang (${referenceNumber})`,
      });
    }

    if (entry.line.returnedQuantity > 0) {
      const returnId = randomUUID();
      await tx
        .insert(returnRecords)
        .values({
          id: returnId,
          workspaceId,
          partnerId,
          reconciliationItemId: itemId,
          productId: entry.product.id,
          quantity: entry.line.returnedQuantity,
          condition: entry.line.returnCondition,
          status: 'IN_TRANSIT',
          reportedAt: now,
          receivedAt: null,
          receivedBy: null,
          notes: `Retur dari ${referenceNumber}`,
          createdBy: userId,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      await appendStockMovement(tx, {
        workspaceId,
        partnerId,
        productId: entry.product.id,
        sourceType: 'RETURN_TRANSIT_IN',
        sourceId: returnId,
        locationFrom: 'PARTNER',
        locationTo: 'RETURN_TRANSIT',
        quantity: entry.line.returnedQuantity,
        occurredAt: now,
        createdBy: userId,
        notes: `Retur transit dari ${referenceNumber} (${entry.line.returnCondition})`,
      });
    }
  }
}

export async function createReconciliation(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: CreateReconciliationInput
): Promise<ReconciliationDetailView> {
  const id = randomUUID();
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const calculated = await buildCalculatedLines(
      tx,
      workspaceId,
      input.partnerId,
      input.periodEnd,
      input.items
    );

    const referenceNumber = input.finalizeImmediately
      ? await nextDocumentNumber(tx, workspaceId, 'REK')
      : null;

    await tx
      .insert(reconciliations)
      .values({
        id,
        workspaceId,
        partnerId: input.partnerId,
        referenceNumber,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        status: input.finalizeImmediately ? 'FINAL' : 'DRAFT',
        notes: input.notes,
        reversalReason: null,
        finalizedAt: input.finalizeImmediately ? now : null,
        reversedAt: null,
        createdBy: userId,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    if (input.finalizeImmediately && referenceNumber) {
      await applyFinalizationMovements(tx, {
        workspaceId,
        reconciliationId: id,
        referenceNumber,
        partnerId: input.partnerId,
        userId,
        now,
        lines: calculated,
      });
    } else {
      for (const entry of calculated) {
        await tx
          .insert(reconciliationItems)
          .values({
            id: randomUUID(),
            reconciliationId: id,
            productId: entry.product.id,
            availableQuantity: entry.availableQuantity,
            physicalRemaining: entry.line.physicalRemaining,
            returnedQuantity: entry.line.returnedQuantity,
            damagedQuantity: entry.line.damagedQuantity,
            lostQuantity: entry.line.lostQuantity,
            soldQuantity: entry.calc.soldQuantity,
            sellingPriceSnapshot: entry.terms.sellingPriceSnapshot,
            commissionBpsSnapshot: entry.terms.commissionBpsSnapshot,
            grossSales: entry.calc.grossSales,
            commissionAmount: entry.calc.commissionAmount,
            netSales: entry.calc.netSales,
            damageResponsibility: entry.terms.damageResponsibility,
            lossResponsibility: entry.terms.lossResponsibility,
            damageChargeSnapshot: entry.terms.damageChargeSnapshot,
            lossChargeSnapshot: entry.terms.lossChargeSnapshot,
            damageChargeTotal: entry.calc.damageChargeTotal,
            lossChargeTotal: entry.calc.lossChargeTotal,
            returnCondition: entry.line.returnCondition,
            lineNotes: entry.line.lineNotes,
          })
          .run();
      }
    }

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: input.finalizeImmediately
        ? 'RECONCILIATION_CREATED_FINAL'
        : 'RECONCILIATION_DRAFT_CREATED',
      entityType: 'reconciliations',
      entityId: id,
      afterData: {
        partnerId: input.partnerId,
        referenceNumber,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        status: input.finalizeImmediately ? 'FINAL' : 'DRAFT',
        itemCount: calculated.length,
      },
    });
  });

  return getReconciliationDetail(db, workspaceId, id);
}

export async function updateDraftReconciliation(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  input: ReconciliationFormInput
): Promise<ReconciliationDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(reconciliations)
      .where(and(eq(reconciliations.id, id), eq(reconciliations.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Rekonsiliasi tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new ConflictError(
        'Hanya rekonsiliasi berstatus Draft yang dapat diubah. Transaksi final harus dikoreksi melalui pembalikan.'
      );
    }

    const calculated = await buildCalculatedLines(
      tx,
      workspaceId,
      input.partnerId,
      input.periodEnd,
      input.items
    );

    await tx
      .update(reconciliations)
      .set({
        partnerId: input.partnerId,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        notes: input.notes,
        updatedAt: now,
      })
      .where(and(eq(reconciliations.id, id), eq(reconciliations.workspaceId, workspaceId)))
      .run();

    await tx
      .delete(reconciliationItems)
      .where(eq(reconciliationItems.reconciliationId, id))
      .run();

    for (const entry of calculated) {
      await tx
        .insert(reconciliationItems)
        .values({
          id: randomUUID(),
          reconciliationId: id,
          productId: entry.product.id,
          availableQuantity: entry.availableQuantity,
          physicalRemaining: entry.line.physicalRemaining,
          returnedQuantity: entry.line.returnedQuantity,
          damagedQuantity: entry.line.damagedQuantity,
          lostQuantity: entry.line.lostQuantity,
          soldQuantity: entry.calc.soldQuantity,
          sellingPriceSnapshot: entry.terms.sellingPriceSnapshot,
          commissionBpsSnapshot: entry.terms.commissionBpsSnapshot,
          grossSales: entry.calc.grossSales,
          commissionAmount: entry.calc.commissionAmount,
          netSales: entry.calc.netSales,
          damageResponsibility: entry.terms.damageResponsibility,
          lossResponsibility: entry.terms.lossResponsibility,
          damageChargeSnapshot: entry.terms.damageChargeSnapshot,
          lossChargeSnapshot: entry.terms.lossChargeSnapshot,
          damageChargeTotal: entry.calc.damageChargeTotal,
          lossChargeTotal: entry.calc.lossChargeTotal,
          returnCondition: entry.line.returnCondition,
          lineNotes: entry.line.lineNotes,
        })
        .run();
    }

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'RECONCILIATION_DRAFT_UPDATED',
      entityType: 'reconciliations',
      entityId: id,
      afterData: {
        partnerId: input.partnerId,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        itemCount: calculated.length,
      },
    });
  });

  return getReconciliationDetail(db, workspaceId, id);
}

export async function finalizeReconciliation(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string
): Promise<ReconciliationDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(reconciliations)
      .where(and(eq(reconciliations.id, id), eq(reconciliations.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Rekonsiliasi tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new ConflictError('Hanya rekonsiliasi berstatus Draft yang dapat difinalisasi.');
    }

    const draftItems = await tx
      .select({
        item: reconciliationItems,
        productName: products.name,
      })
      .from(reconciliationItems)
      .innerJoin(products, eq(reconciliationItems.productId, products.id))
      .where(eq(reconciliationItems.reconciliationId, id))
      .all();

    if (draftItems.length === 0) {
      throw new ValidationError('Rekonsiliasi tidak memiliki item produk.');
    }

    // Verify live partner stock matches draft availableQuantity to prevent stale calculations
    for (const { item, productName } of draftItems) {
      const liveAvailable = await getPartnerProductStock(tx, workspaceId, existing.partnerId, item.productId);
      if (liveAvailable !== item.availableQuantity) {
        throw new ConflictError(
          `Stok tersedia "${productName}" berubah dari ${item.availableQuantity} menjadi ${liveAvailable} sejak draft disimpan. Perbarui draft terlebih dahulu sebelum finalisasi.`
        );
      }
    }

    const calculated = await buildCalculatedLines(
      tx,
      workspaceId,
      existing.partnerId,
      existing.periodEnd,
      draftItems.map(({ item }) => ({
        productId: item.productId,
        physicalRemaining: item.physicalRemaining,
        returnedQuantity: item.returnedQuantity,
        damagedQuantity: item.damagedQuantity,
        lostQuantity: item.lostQuantity,
        returnCondition: item.returnCondition,
        lineNotes: item.lineNotes,
      }))
    );

    const referenceNumber = await nextDocumentNumber(tx, workspaceId, 'REK');

    await tx
      .update(reconciliations)
      .set({
        referenceNumber,
        status: 'FINAL',
        finalizedAt: now,
        updatedAt: now,
      })
      .where(and(eq(reconciliations.id, id), eq(reconciliations.workspaceId, workspaceId)))
      .run();

    await tx
      .delete(reconciliationItems)
      .where(eq(reconciliationItems.reconciliationId, id))
      .run();

    await applyFinalizationMovements(tx, {
      workspaceId,
      reconciliationId: id,
      referenceNumber,
      partnerId: existing.partnerId,
      userId,
      now,
      lines: calculated,
    });

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'RECONCILIATION_FINALIZED',
      entityType: 'reconciliations',
      entityId: id,
      beforeData: { status: 'DRAFT' },
      afterData: {
        status: 'FINAL',
        referenceNumber,
        itemCount: calculated.length,
      },
    });
  });

  return getReconciliationDetail(db, workspaceId, id);
}

export async function cancelDraftReconciliation(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string
): Promise<ReconciliationDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(reconciliations)
      .where(and(eq(reconciliations.id, id), eq(reconciliations.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Rekonsiliasi tidak ditemukan.');
    }
    if (existing.status !== 'DRAFT') {
      throw new ConflictError(
        'Hanya rekonsiliasi berstatus Draft yang dapat dibatalkan. Gunakan pembalikan untuk rekonsiliasi final.'
      );
    }

    await tx
      .update(reconciliations)
      .set({ status: 'CANCELLED', updatedAt: now })
      .where(and(eq(reconciliations.id, id), eq(reconciliations.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'RECONCILIATION_DRAFT_CANCELLED',
      entityType: 'reconciliations',
      entityId: id,
      beforeData: { status: 'DRAFT' },
      afterData: { status: 'CANCELLED' },
    });
  });

  return getReconciliationDetail(db, workspaceId, id);
}

export async function reverseReconciliation(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  id: string,
  input: ReverseReconciliationInput
): Promise<ReconciliationDetailView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(reconciliations)
      .where(and(eq(reconciliations.id, id), eq(reconciliations.workspaceId, workspaceId)))
      .get();
    if (!existing) {
      throw new NotFoundError('Rekonsiliasi tidak ditemukan.');
    }
    if (existing.status !== 'FINAL') {
      throw new ConflictError('Hanya rekonsiliasi berstatus Final yang dapat dibalikkan.');
    }

    const activeInvoiceLink = await tx
      .select({ invoiceId: invoiceReconciliations.invoiceId })
      .from(invoiceReconciliations)
      .where(
        and(
          eq(invoiceReconciliations.reconciliationId, id),
          eq(invoiceReconciliations.isActive, true)
        )
      )
      .get();
    if (activeInvoiceLink) {
      throw new ConflictError(
        'Rekonsiliasi sudah masuk dalam tagihan aktif. Batalkan (void) tagihan terkait terlebih dahulu.'
      );
    }

    const items = await tx
      .select()
      .from(reconciliationItems)
      .where(eq(reconciliationItems.reconciliationId, id))
      .all();

    const itemIds = items.map((i) => i.id);
    const linkedReturns =
      itemIds.length > 0
        ? await tx
            .select()
            .from(returnRecords)
            .where(inArray(returnRecords.reconciliationItemId, itemIds))
            .all()
        : [];

    if (linkedReturns.some((r) => r.status === 'RECEIVED')) {
      throw new ConflictError(
        'Rekonsiliasi tidak dapat dibalikkan karena sebagian/seluruh retur terkait sudah diterima produsen.'
      );
    }

    await tx
      .update(reconciliations)
      .set({
        status: 'REVERSED',
        reversalReason: input.reason,
        reversedAt: now,
        updatedAt: now,
      })
      .where(and(eq(reconciliations.id, id), eq(reconciliations.workspaceId, workspaceId)))
      .run();

    for (const item of items) {
      const restorePartnerQty = item.soldQuantity + item.damagedQuantity + item.lostQuantity;
      if (restorePartnerQty > 0) {
        await appendStockMovement(tx, {
          workspaceId,
          partnerId: existing.partnerId,
          productId: item.productId,
          sourceType: 'RECONCILIATION_REVERSAL',
          sourceId: id,
          locationFrom: null,
          locationTo: 'PARTNER',
          quantity: restorePartnerQty,
          occurredAt: now,
          createdBy: userId,
          notes: `Pembalikan ${existing.referenceNumber ?? id}: ${input.reason}`,
        });
      }
    }

    for (const ret of linkedReturns) {
      if (ret.status === 'IN_TRANSIT') {
        await tx
          .update(returnRecords)
          .set({
            status: 'CANCELLED',
            notes: `${ret.notes} | Dibatalkan karena pembalikan ${existing.referenceNumber ?? id}: ${input.reason}`,
            updatedAt: now,
          })
          .where(and(eq(returnRecords.id, ret.id), eq(returnRecords.workspaceId, workspaceId)))
          .run();

        await appendStockMovement(tx, {
          workspaceId,
          partnerId: existing.partnerId,
          productId: ret.productId,
          sourceType: 'RECONCILIATION_REVERSAL',
          sourceId: id,
          locationFrom: 'RETURN_TRANSIT',
          locationTo: 'PARTNER',
          quantity: ret.quantity,
          occurredAt: now,
          createdBy: userId,
          notes: `Pembatalan transit retur akibat pembalikan ${existing.referenceNumber ?? id}`,
        });
      }
    }

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'RECONCILIATION_REVERSED',
      entityType: 'reconciliations',
      entityId: id,
      beforeData: { status: 'FINAL', referenceNumber: existing.referenceNumber },
      afterData: { status: 'REVERSED', referenceNumber: existing.referenceNumber },
      reason: input.reason,
    });
  });

  return getReconciliationDetail(db, workspaceId, id);
}
