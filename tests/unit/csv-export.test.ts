import { describe, expect, it } from 'vitest';
import type { OperationalFinancialReport } from '@/modules/reporting/application/reporting-service';
import { buildOperationalReportCsv, sanitizeCsvCell } from '@/modules/reporting/domain/csv-export';

describe('Phase 10 unit: CSV export sanitization and report builder', () => {
  it('sanitizes formula-injection prefixes and escapes quotes cleanly', () => {
    expect(sanitizeCsvCell('=SUM(A1:A5)')).toBe(`"'=SUM(A1:A5)"`);
    expect(sanitizeCsvCell('+cmd|"/C calc"')).toBe(`"'+cmd|""/C calc"""`);
    expect(sanitizeCsvCell('-10+20')).toBe(`"'-10+20"`);
    expect(sanitizeCsvCell('@evil()')).toBe(`"'@evil()"`);
    expect(sanitizeCsvCell('\tleading-tab')).toBe(`"'\tleading-tab"`);
    expect(sanitizeCsvCell('\rleading-cr')).toBe(`"'\rleading-cr"`);
    expect(sanitizeCsvCell('Toko "Maju", Jaya')).toBe(`"Toko ""Maju"", Jaya"`);
    expect(sanitizeCsvCell(null)).toBe(`""`);
    expect(sanitizeCsvCell(undefined)).toBe(`""`);
    expect(sanitizeCsvCell(125000)).toBe(`"125000"`);
  });

  it('builds UTF-8 BOM CSV with CRLF lines, filter metadata, summary, partner, and product rows', () => {
    const sampleReport: OperationalFinancialReport = {
      filter: {
        partnerId: null,
        dateFrom: '2026-12-01',
        dateTo: '2026-12-31',
      },
      summary: {
        consignedUnits: 20,
        soldUnits: 10,
        returnedUnits: 3,
        returnsReceivedUnits: 3,
        damagedUnits: 1,
        lostUnits: 1,
        grossSales: 200_000,
        commissionTotal: 20_000,
        netSales: 180_000,
        damageLossCharges: 15_000,
        billedTotal: 195_000,
        paymentsReceived: 100_000,
        outstandingTotal: 95_000,
        currentPartnerStock: 5,
        currentReturnTransitStock: 0,
      },
      byPartner: [
        {
          partnerId: 'partner-1',
          partnerName: '=Toko Formula',
          consignedUnits: 20,
          soldUnits: 10,
          returnedUnits: 3,
          damagedUnits: 1,
          lostUnits: 1,
          grossSales: 200_000,
          commissionTotal: 20_000,
          netSales: 180_000,
          damageLossCharges: 15_000,
          billedTotal: 195_000,
          paymentsReceived: 100_000,
          outstandingTotal: 95_000,
          currentPartnerStock: 5,
          currentReturnTransitStock: 0,
        },
      ],
      byProduct: [
        {
          productId: 'prod-1',
          productName: 'Keripik "Balado"',
          productSku: 'KB-01',
          productUnit: 'pack',
          consignedUnits: 20,
          soldUnits: 10,
          returnedUnits: 3,
          damagedUnits: 1,
          lostUnits: 1,
          grossSales: 200_000,
          commissionTotal: 20_000,
          netSales: 180_000,
          currentPartnerStock: 5,
        },
      ],
    };

    const csv = buildOperationalReportCsv(sampleReport);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('\r\n');
    expect(csv).toContain('"Semua Mitra"');
    expect(csv).toContain('"2026-12-01"');
    expect(csv).toContain('"2026-12-31"');
    expect(csv).toContain('"RINGKASAN"');
    expect(csv).toContain('"Total Outstanding","95000"');
    expect(csv).toContain('"RINGKASAN PER MITRA"');
    expect(csv).toContain(`"'=Toko Formula"`);
    expect(csv).toContain('"RINGKASAN PER PRODUK"');
    expect(csv).toContain(`"Keripik ""Balado"""`);
  });
});
