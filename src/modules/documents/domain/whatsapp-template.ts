import { formatBusinessDate } from '@/lib/date';
import { formatIdr, formatQuantity } from '@/lib/money';
import type { InvoiceDetailView } from '@/modules/finance/application/invoice-service';
import type { ReconciliationDetailView } from '@/modules/reconciliations/application/reconciliation-service';

function cleanCurrency(amount: number): string {
  return formatIdr(amount).replace(/\u00A0/g, ' ');
}

export function buildWhatsappDeepLink(normalizedPhone: string, message: string): string {
  const digits = normalizedPhone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildInvoiceWhatsappMessage(params: {
  businessName: string;
  detail: InvoiceDetailView;
}): string {
  const { businessName, detail } = params;
  const { invoice, partner, linkedReconciliations, paidAmount, outstandingAmount } = detail;

  const sender = businessName || 'TitipTrack';
  const recRefs = linkedReconciliations
    .map((r) => r.referenceNumber ?? r.id)
    .filter(Boolean)
    .join(', ');

  const lines = [
    `Halo ${partner.name},`,
    '',
    `Berikut rincian tagihan konsinyasi dari *${sender}*:`,
    `- No. Tagihan: *${invoice.invoiceNumber ?? invoice.id}*`,
    `- Tanggal Terbit: ${formatBusinessDate(invoice.issueDate)}`,
    ...(invoice.dueDate ? [`- Jatuh Tempo: ${formatBusinessDate(invoice.dueDate)}`] : []),
    ...(recRefs ? [`- Referensi Rekonsiliasi: ${recRefs}`] : []),
    `- Penjualan Kotor: ${cleanCurrency(invoice.subtotalSales)}`,
    `- Komisi Mitra: -${cleanCurrency(invoice.commissionTotal)}`,
    ...(invoice.additionalCharges > 0
      ? [`- Tanggungan Rusak/Hilang: ${cleanCurrency(invoice.additionalCharges)}`]
      : []),
    ...(invoice.adjustments !== 0
      ? [`- Penyesuaian: ${cleanCurrency(invoice.adjustments)}`]
      : []),
    `- *Total Tagihan: ${cleanCurrency(invoice.totalAmount)}*`,
    ...(paidAmount > 0 ? [`- Sudah Dibayar: ${cleanCurrency(paidAmount)}`] : []),
    `- *Sisa Tagihan: ${cleanCurrency(outstandingAmount)}*`,
    '',
    'Mohon periksa lampiran PDF tagihan terkait. Terima kasih atas kerja samanya.',
  ];

  return lines.join('\n');
}

export function buildReconciliationWhatsappMessage(params: {
  businessName: string;
  detail: ReconciliationDetailView;
}): string {
  const { businessName, detail } = params;
  const { reconciliation, partner, totals } = detail;

  const sender = businessName || 'TitipTrack';
  const lines = [
    `Halo ${partner.name},`,
    '',
    `Berikut ringkasan rekonsiliasi stok dari *${sender}*:`,
    `- No. Rekonsiliasi: *${reconciliation.referenceNumber ?? reconciliation.id}*`,
    `- Periode: ${formatBusinessDate(reconciliation.periodStart)} - ${formatBusinessDate(reconciliation.periodEnd)}`,
    `- Stok Tersedia: ${formatQuantity(totals.totalAvailableQuantity)} unit`,
    `- Sisa Fisik: ${formatQuantity(totals.totalPhysicalRemaining)} unit`,
    `- Retur: ${formatQuantity(totals.totalReturnedQuantity)} unit`,
    `- Rusak / Hilang: ${formatQuantity(totals.totalDamagedQuantity)} / ${formatQuantity(totals.totalLostQuantity)} unit`,
    `- *Terjual: ${formatQuantity(totals.totalSoldQuantity)} unit*`,
    `- Penjualan Bersih: ${cleanCurrency(totals.totalNetSales)}`,
    ...(totals.totalDamageCharge + totals.totalLossCharge > 0
      ? [
          `- Tanggungan Rusak/Hilang: ${cleanCurrency(totals.totalDamageCharge + totals.totalLossCharge)}`,
        ]
      : []),
    `- *Total Kewajiban: ${cleanCurrency(totals.totalObligation)}*`,
    '',
    'Mohon tinjau ringkasan ini bersama lampiran PDF rekonsiliasi. Terima kasih.',
  ];

  return lines.join('\n');
}
