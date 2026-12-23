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
import { todayBusinessDate, witaDateRangeToUtc } from '@/lib/date';
import { getRecordedPaidMap } from '@/modules/finance/application/invoice-service';

export interface DashboardMonthlyPoint {
  month: string; // YYYY-MM
  label: string; // e.g. 'Jul', 'Agu'
  netSales: number;
  paymentsReceived: number;
}

export interface DashboardTopPartner {
  partnerId: string;
  partnerName: string;
  partnerStockUnits: number;
  outstandingAmount: number;
}

export interface DashboardSummary {
  kpis: {
    totalPartnerStockUnits: number;
    totalReturnTransitUnits: number;
    activePartnersCount: number;
    activeProductsCount: number;
    unbilledFinalReconciliationsCount: number;
    unbilledObligationTotal: number;
    outstandingInvoicesCount: number;
    totalOutstandingAmount: number;
    draftConsignmentsCount: number;
    draftReconciliationsCount: number;
    pendingReturnsCount: number;
  };
  monthlyTrend: DashboardMonthlyPoint[];
  topPartners: DashboardTopPartner[];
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
  // Prepare 6-month trend buckets up front so all independent queries run in one parallel batch
  const todayStr = todayBusinessDate();
  const [curYear, curMonth] = todayStr.split('-').map(Number);
  const monthFormatter = new Intl.DateTimeFormat('id-ID', { month: 'short' });
  const monthBuckets: DashboardMonthlyPoint[] = [];
  for (let offset = 5; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(curYear!, curMonth! - 1 - offset, 1));
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    monthBuckets.push({
      month: `${y}-${m}`,
      label: monthFormatter.format(dt),
      netSales: 0,
      paymentsReceived: 0,
    });
  }
  const earliestMonthStart = `${monthBuckets[0]!.month}-01`;
  const lastDayOfCurrentMonth = new Date(Date.UTC(curYear!, curMonth!, 0)).getUTCDate();
  const latestMonthEnd = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(lastDayOfCurrentMonth).padStart(2, '0')}`;

  // Stage 1: Execute all independent queries in parallel (1 network wave instead of ~9 sequential waits)
  const [
    stockAgg,
    draftConsignmentRow,
    draftRecRow,
    finalRecs,
    openInvoiceRows,
    pendingReturnsAll,
    recentPayments,
    recentActivities,
    activePartnerCountRow,
    activeProductCountRow,
    partnerStockRows,
    trendRecRows,
    trendPayRows,
  ] = await Promise.all([
    db
      .select({
        partnerUnits: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PARTNER' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'PARTNER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
        transitUnits: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'RETURN_TRANSIT' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'RETURN_TRANSIT' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
      })
      .from(stockLedger)
      .where(eq(stockLedger.workspaceId, workspaceId))
      .get(),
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
    db
      .select({ id: reconciliations.id })
      .from(reconciliations)
      .where(and(eq(reconciliations.workspaceId, workspaceId), eq(reconciliations.status, 'FINAL')))
      .all(),
    db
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
      .all(),
    db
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
      .all(),
    db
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
      .all(),
    db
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
      .all(),
    db
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(partners)
      .where(and(eq(partners.workspaceId, workspaceId), eq(partners.isActive, true)))
      .get(),
    db
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(products)
      .where(and(eq(products.workspaceId, workspaceId), eq(products.isActive, true)))
      .get(),
    db
      .select({
        partnerId: partners.id,
        partnerName: partners.name,
        partnerUnits: sql<number>`COALESCE(SUM(CASE WHEN ${stockLedger.locationTo} = 'PARTNER' THEN ${stockLedger.quantity} WHEN ${stockLedger.locationFrom} = 'PARTNER' THEN -${stockLedger.quantity} ELSE 0 END), 0)`,
      })
      .from(partners)
      .leftJoin(
        stockLedger,
        and(eq(stockLedger.partnerId, partners.id), eq(stockLedger.workspaceId, workspaceId))
      )
      .where(and(eq(partners.workspaceId, workspaceId), eq(partners.isActive, true)))
      .groupBy(partners.id, partners.name)
      .all(),
    db
      .select({
        periodEnd: reconciliations.periodEnd,
        netSales: reconciliationItems.netSales,
      })
      .from(reconciliationItems)
      .innerJoin(reconciliations, eq(reconciliationItems.reconciliationId, reconciliations.id))
      .where(
        and(
          eq(reconciliations.workspaceId, workspaceId),
          eq(reconciliations.status, 'FINAL'),
          gte(reconciliations.periodEnd, earliestMonthStart),
          lte(reconciliations.periodEnd, latestMonthEnd)
        )
      )
      .all(),
    db
      .select({
        paymentDate: payments.paymentDate,
        amount: payments.amount,
      })
      .from(payments)
      .where(
        and(
          eq(payments.workspaceId, workspaceId),
          eq(payments.status, 'RECORDED'),
          gte(payments.paymentDate, earliestMonthStart),
          lte(payments.paymentDate, latestMonthEnd)
        )
      )
      .all(),
  ]);

  // Stage 2: Dependent lookups run in parallel
  const finalIds = finalRecs.map((r) => r.id);
  const openInvoiceIds = openInvoiceRows.map((i) => i.id);

  const [activeLinks, paidMap] = await Promise.all([
    finalIds.length > 0
      ? db
          .select({ reconciliationId: invoiceReconciliations.reconciliationId })
          .from(invoiceReconciliations)
          .where(
            and(
              inArray(invoiceReconciliations.reconciliationId, finalIds),
              eq(invoiceReconciliations.isActive, true)
            )
          )
          .all()
      : Promise.resolve([]),
    openInvoiceIds.length > 0
      ? getRecordedPaidMap(db, openInvoiceIds)
      : Promise.resolve(new Map<string, number>()),
  ]);

  const billedSet = new Set(activeLinks.map((l) => l.reconciliationId));
  const unbilledIds = finalIds.filter((id) => !billedSet.has(id));
  const unbilledFinalReconciliationsCount = unbilledIds.length;
  let unbilledObligationTotal = 0;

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

  const outstandingByPartner = new Map<string, number>();
  for (const inv of unpaidInvoices) {
    outstandingByPartner.set(
      inv.partnerId,
      (outstandingByPartner.get(inv.partnerId) ?? 0) + inv.outstandingAmount
    );
  }

  const topPartners: DashboardTopPartner[] = partnerStockRows
    .map((row) => ({
      partnerId: row.partnerId,
      partnerName: row.partnerName,
      partnerStockUnits: Math.max(0, Number(row.partnerUnits ?? 0)),
      outstandingAmount: outstandingByPartner.get(row.partnerId) ?? 0,
    }))
    .filter((p) => p.partnerStockUnits > 0 || p.outstandingAmount > 0)
    .sort((a, b) => b.partnerStockUnits - a.partnerStockUnits || b.outstandingAmount - a.outstandingAmount)
    .slice(0, 5);

  const bucketMap = new Map(monthBuckets.map((b) => [b.month, b]));
  for (const row of trendRecRows) {
    const bucket = bucketMap.get(row.periodEnd.slice(0, 7));
    if (bucket) bucket.netSales += Number(row.netSales ?? 0);
  }
  for (const row of trendPayRows) {
    const bucket = bucketMap.get(row.paymentDate.slice(0, 7));
    if (bucket) bucket.paymentsReceived += Number(row.amount ?? 0);
  }

  return {
    kpis: {
      totalPartnerStockUnits: Number(stockAgg?.partnerUnits ?? 0),
      totalReturnTransitUnits: Number(stockAgg?.transitUnits ?? 0),
      activePartnersCount: Number(activePartnerCountRow?.cnt ?? 0),
      activeProductsCount: Number(activeProductCountRow?.cnt ?? 0),
      unbilledFinalReconciliationsCount,
      unbilledObligationTotal,
      outstandingInvoicesCount: unpaidInvoices.length,
      totalOutstandingAmount,
      draftConsignmentsCount: Number(draftConsignmentRow?.cnt ?? 0),
      draftReconciliationsCount: Number(draftRecRow?.cnt ?? 0),
      pendingReturnsCount: pendingReturnsAll.length,
    },
    monthlyTrend: monthBuckets,
    topPartners,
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
