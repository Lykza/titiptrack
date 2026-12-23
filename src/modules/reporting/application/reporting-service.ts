import { and, asc, desc, eq, gte, inArray, lte, ne, sql } from 'drizzle-orm';
import type { AppDatabase } from '@/db';
import {
  auditLogs,
  consignmentItems,
  consignments,
  invoiceReconciliations,
  invoices,
  partners,
  payments,
  products,
  reconciliationItems,
  reconciliations,
  returnRecords,
  stockLedger,
  users,
} from '@/db/schema';
import { witaDateRangeToUtc } from '@/lib/date';
import { getRecordedPaidMap } from '@/modules/finance/application/invoice-service';

export interface DashboardSummary {
  kpis: {
    totalPartnerStockUnits: number;
    totalReturnTransitUnits: number;
    unbilledFinalReconciliationsCount: number;
    unbilledObligationTotal: number;
    outstandingInvoicesCount: number;
    totalOutstandingAmount: number;
    draftConsignmentsCount: number;
    draftReconciliationsCount: number;
    pendingReturnsCount: number;
  };
  unpaidInvoices: {
    id: string;
    invoiceNumber: string | null;
    partnerId: string;
    partnerName: string;
    issueDate: string;
    dueDate: string | null;
    totalAmount: number;
    outstandingAmount: number;
    status: string;
  }[];
  pendingReturns: {
    id: string;
    partnerName: string;
    productName: string;
    productUnit: string;
    quantity: number;
    condition: string;
    reportedAt: string;
  }[];
  recentPayments: {
    id: string;
    paymentNumber: string;
    partnerName: string;
    paymentDate: string;
    paymentMethod: string;
    amount: number;
  }[];
  recentActivities: {
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    userName: string | null;
  }[];
}

export interface ReportFilter {
  partnerId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface PartnerReportRow {
  partnerId: string;
  partnerName: string;
  consignedUnits: number;
  soldUnits: number;
  returnedUnits: number;
  damagedUnits: number;
  lostUnits: number;
  grossSales: number;
  commissionTotal: number;
  netSales: number;
  damageLossCharges: number;
  billedTotal: number;
  paymentsReceived: number;
  outstandingTotal: number;
  currentPartnerStock: number;
  currentReturnTransitStock: number;
}

export interface ProductReportRow {
  productId: string;
  productName: string;
  productSku: string | null;
  productUnit: string;
  consignedUnits: number;
  soldUnits: number;
  returnedUnits: number;
  damagedUnits: number;
  lostUnits: number;
  grossSales: number;
  commissionTotal: number;
  netSales: number;
  currentPartnerStock: number;
}

export interface OperationalFinancialReport {
  filter: {
    partnerId: string | null;
    dateFrom: string | null;
    dateTo: string | null;
  };
  summary: {
    consignedUnits: number;
    soldUnits: number;
    returnedUnits: number;
    returnsReceivedUnits: number;
    damagedUnits: number;
    lostUnits: number;
    grossSales: number;
    commissionTotal: number;
    netSales: number;
    damageLossCharges: number;
    billedTotal: number;
    paymentsReceived: number;
    outstandingTotal: number;
    currentPartnerStock: number;
    currentReturnTransitStock: number;
  };
  byPartner: PartnerReportRow[];
  byProduct: ProductReportRow[];
}

export async function getDashboardSummary(
  db: AppDatabase,
  workspaceId: string
): Promise<DashboardSummary> {
  // 1. Live stock balances across PARTNER and RETURN_TRANSIT
  const stockAgg = await db
    .select({
      partnerUnits: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PARTNER' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'PARTNER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
      transitUnits: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'RETURN_TRANSIT' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'RETURN_TRANSIT' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
    })
    .from(stockLedger)
    .where(eq(stockLedger.workspaceId, workspaceId))
    .get();

  // 2. Draft counts
  const [draftConsignmentRow, draftRecRow] = await Promise.all([
    db
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(consignments)
      .where(and(eq(consignments.workspaceId, workspaceId), eq(consignments.status, 'DRAFT')))
      .get(),
    db
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(reconciliations)
      .where(and(eq(reconciliations.workspaceId, workspaceId), eq(reconciliations.status, 'DRAFT')))
      .get(),
  ]);

  // 3. Final reconciliations not yet attached to an active invoice
  const finalRecs = await db
    .select({ id: reconciliations.id })
    .from(reconciliations)
    .where(and(eq(reconciliations.workspaceId, workspaceId), eq(reconciliations.status, 'FINAL')))
    .all();

  let unbilledFinalReconciliationsCount = 0;
  let unbilledObligationTotal = 0;

  if (finalRecs.length > 0) {
    const finalIds = finalRecs.map((r) => r.id);
    const activeLinks = await db
      .select({ reconciliationId: invoiceReconciliations.reconciliationId })
      .from(invoiceReconciliations)
      .where(
        and(
          inArray(invoiceReconciliations.reconciliationId, finalIds),
          eq(invoiceReconciliations.isActive, true)
        )
      )
      .all();

    const billedSet = new Set(activeLinks.map((l) => l.reconciliationId));
    const unbilledIds = finalIds.filter((id) => !billedSet.has(id));
    unbilledFinalReconciliationsCount = unbilledIds.length;

    if (unbilledIds.length > 0) {
      const obligRow = await db
        .select({
          total: sql<number>`COALESCE(SUM(${reconciliationItems.netSales} + ${reconciliationItems.damageChargeTotal} + ${reconciliationItems.lossChargeTotal}), 0)`,
        })
        .from(reconciliationItems)
        .where(inArray(reconciliationItems.reconciliationId, unbilledIds))
        .get();
      unbilledObligationTotal = Number(obligRow?.total ?? 0);
    }
  }

  // 4. Outstanding invoices
  const openInvoiceRows = await db
    .select({
      id: invoices.id,
      invoiceNumber: invoices.invoiceNumber,
      partnerId: invoices.partnerId,
      partnerName: partners.name,
      issueDate: invoices.issueDate,
      dueDate: invoices.dueDate,
      totalAmount: invoices.totalAmount,
      status: invoices.status,
    })
    .from(invoices)
    .innerJoin(partners, eq(invoices.partnerId, partners.id))
    .where(
      and(
        eq(invoices.workspaceId, workspaceId),
        inArray(invoices.status, ['ISSUED', 'PARTIALLY_PAID'])
      )
    )
    .orderBy(asc(invoices.dueDate), asc(invoices.issueDate))
    .all();

  const paidMap = await getRecordedPaidMap(
    db,
    openInvoiceRows.map((i) => i.id)
  );

  let totalOutstandingAmount = 0;
  const unpaidInvoices = openInvoiceRows.map((inv) => {
    const paid = paidMap.get(inv.id) ?? 0;
    const outstandingAmount = Math.max(0, inv.totalAmount - paid);
    totalOutstandingAmount += outstandingAmount;
    return {
      ...inv,
      outstandingAmount,
    };
  });

  // 5. Pending returns in transit
  const pendingReturnsAll = await db
    .select({
      id: returnRecords.id,
      partnerName: partners.name,
      productName: products.name,
      productUnit: products.unit,
      quantity: returnRecords.quantity,
      condition: returnRecords.condition,
      reportedAt: returnRecords.reportedAt,
    })
    .from(returnRecords)
    .innerJoin(partners, eq(returnRecords.partnerId, partners.id))
    .innerJoin(products, eq(returnRecords.productId, products.id))
    .where(and(eq(returnRecords.workspaceId, workspaceId), eq(returnRecords.status, 'IN_TRANSIT')))
    .orderBy(desc(returnRecords.reportedAt))
    .all();

  // 6. Recent recorded payments
  const recentPayments = await db
    .select({
      id: payments.id,
      paymentNumber: payments.paymentNumber,
      partnerName: partners.name,
      paymentDate: payments.paymentDate,
      paymentMethod: payments.paymentMethod,
      amount: payments.amount,
    })
    .from(payments)
    .innerJoin(partners, eq(payments.partnerId, partners.id))
    .where(and(eq(payments.workspaceId, workspaceId), eq(payments.status, 'RECORDED')))
    .orderBy(desc(payments.paymentDate), desc(payments.createdAt))
    .limit(5)
    .all();

  // 7. Recent audit activities
  const recentActivities = await db
    .select({
      id: auditLogs.id,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      createdAt: auditLogs.createdAt,
      userName: users.name,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.userId, users.id))
    .where(eq(auditLogs.workspaceId, workspaceId))
    .orderBy(desc(auditLogs.createdAt))
    .limit(8)
    .all();

  return {
    kpis: {
      totalPartnerStockUnits: Number(stockAgg?.partnerUnits ?? 0),
      totalReturnTransitUnits: Number(stockAgg?.transitUnits ?? 0),
      unbilledFinalReconciliationsCount,
      unbilledObligationTotal,
      outstandingInvoicesCount: unpaidInvoices.length,
      totalOutstandingAmount,
      draftConsignmentsCount: Number(draftConsignmentRow?.cnt ?? 0),
      draftReconciliationsCount: Number(draftRecRow?.cnt ?? 0),
      pendingReturnsCount: pendingReturnsAll.length,
    },
    unpaidInvoices: unpaidInvoices.slice(0, 5),
    pendingReturns: pendingReturnsAll.slice(0, 5),
    recentPayments,
    recentActivities,
  };
}

export async function getOperationalFinancialReport(
  db: AppDatabase,
  workspaceId: string,
  filter: ReportFilter = {}
): Promise<OperationalFinancialReport> {
  const partnerId = filter.partnerId || null;
  const dateFrom = filter.dateFrom || null;
  const dateTo = filter.dateTo || null;

  const [partnerRows, productRows] = await Promise.all([
    db
      .select({ id: partners.id, name: partners.name })
      .from(partners)
      .where(
        partnerId
          ? and(eq(partners.workspaceId, workspaceId), eq(partners.id, partnerId))
          : eq(partners.workspaceId, workspaceId)
      )
      .orderBy(asc(partners.name))
      .all(),
    db
      .select({
        id: products.id,
        name: products.name,
        sku: products.sku,
        unit: products.unit,
      })
      .from(products)
      .where(eq(products.workspaceId, workspaceId))
      .orderBy(asc(products.name))
      .all(),
  ]);

  const partnerMap = new Map<string, PartnerReportRow>(
    partnerRows.map((p) => [
      p.id,
      {
        partnerId: p.id,
        partnerName: p.name,
        consignedUnits: 0,
        soldUnits: 0,
        returnedUnits: 0,
        damagedUnits: 0,
        lostUnits: 0,
        grossSales: 0,
        commissionTotal: 0,
        netSales: 0,
        damageLossCharges: 0,
        billedTotal: 0,
        paymentsReceived: 0,
        outstandingTotal: 0,
        currentPartnerStock: 0,
        currentReturnTransitStock: 0,
      },
    ])
  );

  const productMap = new Map<string, ProductReportRow>(
    productRows.map((p) => [
      p.id,
      {
        productId: p.id,
        productName: p.name,
        productSku: p.sku,
        productUnit: p.unit,
        consignedUnits: 0,
        soldUnits: 0,
        returnedUnits: 0,
        damagedUnits: 0,
        lostUnits: 0,
        grossSales: 0,
        commissionTotal: 0,
        netSales: 0,
        currentPartnerStock: 0,
      },
    ])
  );

  // 1. Confirmed consignments in period
  const conConditions = [
    eq(consignments.workspaceId, workspaceId),
    eq(consignments.status, 'CONFIRMED'),
  ];
  if (partnerId) conConditions.push(eq(consignments.partnerId, partnerId));
  if (dateFrom) conConditions.push(gte(consignments.consignmentDate, dateFrom));
  if (dateTo) conConditions.push(lte(consignments.consignmentDate, dateTo));

  const conItems = await db
    .select({
      partnerId: consignments.partnerId,
      productId: consignmentItems.productId,
      quantity: consignmentItems.quantity,
    })
    .from(consignmentItems)
    .innerJoin(consignments, eq(consignmentItems.consignmentId, consignments.id))
    .where(and(...conConditions))
    .all();

  let totalConsignedUnits = 0;
  for (const row of conItems) {
    totalConsignedUnits += row.quantity;
    const pRow = partnerMap.get(row.partnerId);
    if (pRow) pRow.consignedUnits += row.quantity;
    const prodRow = productMap.get(row.productId);
    if (prodRow) prodRow.consignedUnits += row.quantity;
  }

  // 2. Final reconciliations in period (by periodEnd)
  const recConditions = [
    eq(reconciliations.workspaceId, workspaceId),
    eq(reconciliations.status, 'FINAL'),
  ];
  if (partnerId) recConditions.push(eq(reconciliations.partnerId, partnerId));
  if (dateFrom) recConditions.push(gte(reconciliations.periodEnd, dateFrom));
  if (dateTo) recConditions.push(lte(reconciliations.periodEnd, dateTo));

  const recItems = await db
    .select({
      partnerId: reconciliations.partnerId,
      productId: reconciliationItems.productId,
      soldQuantity: reconciliationItems.soldQuantity,
      returnedQuantity: reconciliationItems.returnedQuantity,
      damagedQuantity: reconciliationItems.damagedQuantity,
      lostQuantity: reconciliationItems.lostQuantity,
      grossSales: reconciliationItems.grossSales,
      commissionAmount: reconciliationItems.commissionAmount,
      netSales: reconciliationItems.netSales,
      damageChargeTotal: reconciliationItems.damageChargeTotal,
      lossChargeTotal: reconciliationItems.lossChargeTotal,
    })
    .from(reconciliationItems)
    .innerJoin(reconciliations, eq(reconciliationItems.reconciliationId, reconciliations.id))
    .where(and(...recConditions))
    .all();

  let soldUnits = 0;
  let returnedUnits = 0;
  let damagedUnits = 0;
  let lostUnits = 0;
  let grossSales = 0;
  let commissionTotal = 0;
  let netSales = 0;
  let damageLossCharges = 0;

  for (const item of recItems) {
    const charges = item.damageChargeTotal + item.lossChargeTotal;
    soldUnits += item.soldQuantity;
    returnedUnits += item.returnedQuantity;
    damagedUnits += item.damagedQuantity;
    lostUnits += item.lostQuantity;
    grossSales += item.grossSales;
    commissionTotal += item.commissionAmount;
    netSales += item.netSales;
    damageLossCharges += charges;

    const pRow = partnerMap.get(item.partnerId);
    if (pRow) {
      pRow.soldUnits += item.soldQuantity;
      pRow.returnedUnits += item.returnedQuantity;
      pRow.damagedUnits += item.damagedQuantity;
      pRow.lostUnits += item.lostQuantity;
      pRow.grossSales += item.grossSales;
      pRow.commissionTotal += item.commissionAmount;
      pRow.netSales += item.netSales;
      pRow.damageLossCharges += charges;
    }

    const prodRow = productMap.get(item.productId);
    if (prodRow) {
      prodRow.soldUnits += item.soldQuantity;
      prodRow.returnedUnits += item.returnedQuantity;
      prodRow.damagedUnits += item.damagedQuantity;
      prodRow.lostUnits += item.lostQuantity;
      prodRow.grossSales += item.grossSales;
      prodRow.commissionTotal += item.commissionAmount;
      prodRow.netSales += item.netSales;
    }
  }

  // 3. Returns received in period
  const retConditions = [
    eq(returnRecords.workspaceId, workspaceId),
    eq(returnRecords.status, 'RECEIVED'),
  ];
  if (partnerId) retConditions.push(eq(returnRecords.partnerId, partnerId));
  if (dateFrom && dateTo) {
    const { startUtc, endUtc } = witaDateRangeToUtc(dateFrom, dateTo);
    retConditions.push(gte(returnRecords.receivedAt, startUtc));
    retConditions.push(lte(returnRecords.receivedAt, endUtc));
  } else if (dateFrom) {
    const { startUtc } = witaDateRangeToUtc(dateFrom, dateFrom);
    retConditions.push(gte(returnRecords.receivedAt, startUtc));
  } else if (dateTo) {
    const { endUtc } = witaDateRangeToUtc(dateTo, dateTo);
    retConditions.push(lte(returnRecords.receivedAt, endUtc));
  }

  const receivedReturnRow = await db
    .select({
      qty: sql<number>`COALESCE(SUM(${returnRecords.quantity}), 0)`,
    })
    .from(returnRecords)
    .where(and(...retConditions))
    .get();
  const returnsReceivedUnits = Number(receivedReturnRow?.qty ?? 0);

  // 4. Issued/Active Invoices in period (excludes DRAFT and VOIDED)
  const invConditions = [
    eq(invoices.workspaceId, workspaceId),
    ne(invoices.status, 'DRAFT'),
    ne(invoices.status, 'VOIDED'),
  ];
  if (partnerId) invConditions.push(eq(invoices.partnerId, partnerId));
  if (dateFrom) invConditions.push(gte(invoices.issueDate, dateFrom));
  if (dateTo) invConditions.push(lte(invoices.issueDate, dateTo));

  const invoiceRows = await db
    .select({
      id: invoices.id,
      partnerId: invoices.partnerId,
      totalAmount: invoices.totalAmount,
    })
    .from(invoices)
    .where(and(...invConditions))
    .all();

  const paidByInvoice = await getRecordedPaidMap(
    db,
    invoiceRows.map((i) => i.id)
  );

  let billedTotal = 0;
  let outstandingTotal = 0;
  for (const inv of invoiceRows) {
    const paid = paidByInvoice.get(inv.id) ?? 0;
    const outstanding = Math.max(0, inv.totalAmount - paid);
    billedTotal += inv.totalAmount;
    outstandingTotal += outstanding;

    const pRow = partnerMap.get(inv.partnerId);
    if (pRow) {
      pRow.billedTotal += inv.totalAmount;
      pRow.outstandingTotal += outstanding;
    }
  }

  // 5. Recorded Payments in period
  const payConditions = [
    eq(payments.workspaceId, workspaceId),
    eq(payments.status, 'RECORDED'),
  ];
  if (partnerId) payConditions.push(eq(payments.partnerId, partnerId));
  if (dateFrom) payConditions.push(gte(payments.paymentDate, dateFrom));
  if (dateTo) payConditions.push(lte(payments.paymentDate, dateTo));

  const paymentRows = await db
    .select({
      partnerId: payments.partnerId,
      amount: payments.amount,
    })
    .from(payments)
    .where(and(...payConditions))
    .all();

  let paymentsReceived = 0;
  for (const p of paymentRows) {
    paymentsReceived += p.amount;
    const pRow = partnerMap.get(p.partnerId);
    if (pRow) pRow.paymentsReceived += p.amount;
  }

  // 6. Current live stock positions per partner & product
  const stockConditions = [
    eq(stockLedger.workspaceId, workspaceId),
    sql`${stockLedger.partnerId} IS NOT NULL`,
  ];
  if (partnerId) stockConditions.push(eq(stockLedger.partnerId, partnerId));

  const stockRows = await db
    .select({
      partnerId: stockLedger.partnerId,
      productId: stockLedger.productId,
      partnerQty: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PARTNER' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'PARTNER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
      transitQty: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'RETURN_TRANSIT' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'RETURN_TRANSIT' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
    })
    .from(stockLedger)
    .where(and(...stockConditions))
    .groupBy(stockLedger.partnerId, stockLedger.productId)
    .all();

  let currentPartnerStock = 0;
  let currentReturnTransitStock = 0;
  for (const s of stockRows) {
    const pq = Number(s.partnerQty);
    const tq = Number(s.transitQty);
    currentPartnerStock += pq;
    currentReturnTransitStock += tq;

    if (s.partnerId) {
      const pRow = partnerMap.get(s.partnerId);
      if (pRow) {
        pRow.currentPartnerStock += pq;
        pRow.currentReturnTransitStock += tq;
      }
    }
    const prodRow = productMap.get(s.productId);
    if (prodRow) {
      prodRow.currentPartnerStock += pq;
    }
  }

  const byPartner = Array.from(partnerMap.values()).filter(
    (r) =>
      r.consignedUnits > 0 ||
      r.soldUnits > 0 ||
      r.billedTotal > 0 ||
      r.paymentsReceived > 0 ||
      r.currentPartnerStock > 0 ||
      r.currentReturnTransitStock > 0
  );

  const byProduct = Array.from(productMap.values()).filter(
    (r) =>
      r.consignedUnits > 0 ||
      r.soldUnits > 0 ||
      r.returnedUnits > 0 ||
      r.damagedUnits > 0 ||
      r.lostUnits > 0 ||
      r.currentPartnerStock > 0
  );

  return {
    filter: { partnerId, dateFrom, dateTo },
    summary: {
      consignedUnits: totalConsignedUnits,
      soldUnits,
      returnedUnits,
      returnsReceivedUnits,
      damagedUnits,
      lostUnits,
      grossSales,
      commissionTotal,
      netSales,
      damageLossCharges,
      billedTotal,
      paymentsReceived,
      outstandingTotal,
      currentPartnerStock,
      currentReturnTransitStock,
    },
    byPartner,
    byProduct,
  };
}
