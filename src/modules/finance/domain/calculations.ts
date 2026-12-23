import { ConflictError, ValidationError } from '@/lib/errors';

export interface InvoiceSourceTotals {
  grossSales: number;
  commissionAmount: number;
  damageChargeTotal: number;
  lossChargeTotal: number;
}

export interface InvoiceManualAdjustment {
  description: string;
  amount: number;
}

export interface ComputedInvoiceTotals {
  subtotalSales: number;
  commissionTotal: number;
  additionalCharges: number;
  adjustments: number;
  totalAmount: number;
}

export function computeInvoiceTotals(
  sourceItems: InvoiceSourceTotals[],
  manualAdjustments: InvoiceManualAdjustment[] = []
): ComputedInvoiceTotals {
  let subtotalSales = 0;
  let commissionTotal = 0;
  let additionalCharges = 0;

  for (const item of sourceItems) {
    subtotalSales += item.grossSales;
    commissionTotal += item.commissionAmount;
    additionalCharges += item.damageChargeTotal + item.lossChargeTotal;
  }

  let adjustments = 0;
  for (const adj of manualAdjustments) {
    if (!Number.isSafeInteger(adj.amount)) {
      throw new ValidationError('Nominal penyesuaian harus berupa bilangan bulat Rupiah.');
    }
    adjustments += adj.amount;
  }

  const netSales = subtotalSales - commissionTotal;
  const totalAmount = netSales + additionalCharges + adjustments;

  if (totalAmount < 0) {
    throw new ValidationError(
      'Total tagihan tidak boleh bernilai negatif. Periksa kembali penyesuaian tagihan.'
    );
  }

  return {
    subtotalSales,
    commissionTotal,
    additionalCharges,
    adjustments,
    totalAmount,
  };
}

export function computeInvoicePaymentStatus(
  totalAmount: number,
  paidAmount: number
): 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' {
  if (paidAmount < 0 || paidAmount > totalAmount) {
    throw new ConflictError(
      `Total pembayaran teralokasi (${paidAmount}) melebihi nilai tagihan (${totalAmount}).`
    );
  }
  if (paidAmount === totalAmount) {
    return 'PAID';
  }
  if (paidAmount > 0) {
    return 'PARTIALLY_PAID';
  }
  return 'ISSUED';
}

export interface AllocationCheckItem {
  invoiceId: string;
  invoiceNumber: string | null;
  outstandingAmount: number;
  allocatedAmount: number;
}

export function validatePaymentAllocations(
  paymentAmount: number,
  items: AllocationCheckItem[]
): void {
  if (!Number.isSafeInteger(paymentAmount) || paymentAmount <= 0) {
    throw new ValidationError('Nominal pembayaran harus berupa bilangan bulat positif.');
  }
  if (items.length === 0) {
    throw new ValidationError('Pembayaran harus dialokasikan ke minimal satu tagihan.');
  }

  let totalAllocated = 0;
  const seen = new Set<string>();

  for (const item of items) {
    if (seen.has(item.invoiceId)) {
      throw new ValidationError('Tagihan yang sama tidak boleh muncul lebih dari satu kali.');
    }
    seen.add(item.invoiceId);

    if (!Number.isSafeInteger(item.allocatedAmount) || item.allocatedAmount <= 0) {
      throw new ValidationError('Nominal alokasi per tagihan harus lebih besar dari 0.');
    }
    if (item.allocatedAmount > item.outstandingAmount) {
      throw new ConflictError(
        `Alokasi untuk tagihan ${item.invoiceNumber ?? item.invoiceId} (${item.allocatedAmount}) melebihi sisa tagihan (${item.outstandingAmount}).`
      );
    }
    totalAllocated += item.allocatedAmount;
  }

  if (totalAllocated !== paymentAmount) {
    throw new ValidationError(
      `Total alokasi (${totalAllocated}) harus sama persis dengan nominal pembayaran (${paymentAmount}).`
    );
  }
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  TRANSFER: 'Transfer Bank',
  CASH: 'Tunai',
  QRIS: 'QRIS',
  OTHER: 'Lainnya',
};

export function formatPaymentMethod(method: string): string {
  return PAYMENT_METHOD_LABELS[method] ?? method;
}
