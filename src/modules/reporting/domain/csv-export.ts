import type { OperationalFinancialReport } from '@/modules/reporting/application/reporting-service';

const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '""';
  }

  let text = String(value);
  if (FORMULA_TRIGGER_RE.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

function formatCsvRow(cells: Array<string | number | null | undefined>): string {
  return cells.map(sanitizeCsvCell).join(',');
}

export function buildOperationalReportCsv(report: OperationalFinancialReport): string {
  const rows: string[] = [];

  rows.push(formatCsvRow(['Laporan Operasional & Keuangan TitipTrack']));
  rows.push(
    formatCsvRow([
      'Filter Mitra',
      report.filter.partnerId ?? 'Semua Mitra',
      'Dari Tanggal',
      report.filter.dateFrom ?? '-',
      'Sampai Tanggal',
      report.filter.dateTo ?? '-',
    ]),
  );
  rows.push('');

  rows.push(formatCsvRow(['RINGKASAN']));
  rows.push(formatCsvRow(['Metrik', 'Nilai']));
  const { summary } = report;
  const summaryRows: Array<[string, number]> = [
    ['Unit Dititipkan', summary.consignedUnits],
    ['Unit Terjual', summary.soldUnits],
    ['Unit Retur (Rekonsiliasi)', summary.returnedUnits],
    ['Unit Retur Diterima', summary.returnsReceivedUnits],
    ['Unit Rusak', summary.damagedUnits],
    ['Unit Hilang', summary.lostUnits],
    ['Stok Aktif di Mitra', summary.currentPartnerStock],
    ['Stok Transit Retur', summary.currentReturnTransitStock],
    ['Penjualan Kotor', summary.grossSales],
    ['Total Komisi', summary.commissionTotal],
    ['Penjualan Bersih', summary.netSales],
    ['Beban Rusak/Hilang', summary.damageLossCharges],
    ['Total Ditagih', summary.billedTotal],
    ['Pembayaran Diterima', summary.paymentsReceived],
    ['Total Outstanding', summary.outstandingTotal],
  ];
  for (const [label, value] of summaryRows) {
    rows.push(formatCsvRow([label, value]));
  }
  rows.push('');

  rows.push(formatCsvRow(['RINGKASAN PER MITRA']));
  rows.push(
    formatCsvRow([
      'ID Mitra',
      'Nama Mitra',
      'Dititipkan',
      'Terjual',
      'Retur',
      'Rusak',
      'Hilang',
      'Penjualan Kotor',
      'Komisi',
      'Penjualan Bersih',
      'Beban Rusak/Hilang',
      'Ditagih',
      'Dibayar',
      'Outstanding',
      'Stok di Mitra',
      'Stok Transit Retur',
    ]),
  );
  for (const partner of report.byPartner) {
    rows.push(
      formatCsvRow([
        partner.partnerId,
        partner.partnerName,
        partner.consignedUnits,
        partner.soldUnits,
        partner.returnedUnits,
        partner.damagedUnits,
        partner.lostUnits,
        partner.grossSales,
        partner.commissionTotal,
        partner.netSales,
        partner.damageLossCharges,
        partner.billedTotal,
        partner.paymentsReceived,
        partner.outstandingTotal,
        partner.currentPartnerStock,
        partner.currentReturnTransitStock,
      ]),
    );
  }
  rows.push('');

  rows.push(formatCsvRow(['RINGKASAN PER PRODUK']));
  rows.push(
    formatCsvRow([
      'ID Produk',
      'Nama Produk',
      'SKU',
      'Satuan',
      'Dititipkan',
      'Terjual',
      'Retur',
      'Rusak',
      'Hilang',
      'Penjualan Kotor',
      'Komisi',
      'Penjualan Bersih',
      'Stok di Mitra',
    ]),
  );
  for (const product of report.byProduct) {
    rows.push(
      formatCsvRow([
        product.productId,
        product.productName,
        product.productSku ?? '',
        product.productUnit,
        product.consignedUnits,
        product.soldUnits,
        product.returnedUnits,
        product.damagedUnits,
        product.lostUnits,
        product.grossSales,
        product.commissionTotal,
        product.netSales,
        product.currentPartnerStock,
      ]),
    );
  }

  return `\uFEFF${rows.join('\r\n')}\r\n`;
}
