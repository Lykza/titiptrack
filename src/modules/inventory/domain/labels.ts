import type { StockLedgerSourceType, StockLocation } from '@/db/schema';

export const STOCK_LOCATION_LABELS: Record<StockLocation, string> = {
  PRODUCER: 'Produsen',
  PARTNER: 'Toko Mitra',
  RETURN_TRANSIT: 'Transit Retur',
};

export const STOCK_SOURCE_TYPE_LABELS: Record<StockLedgerSourceType, string> = {
  CONSIGNMENT: 'Penitipan',
  CONSIGNMENT_REVERSAL: 'Pembalikan Penitipan',
  RECONCILIATION_SALE: 'Penjualan Rekonsiliasi',
  RECONCILIATION_DAMAGED: 'Rusak Rekonsiliasi',
  RECONCILIATION_LOST: 'Hilang Rekonsiliasi',
  RECONCILIATION_REVERSAL: 'Pembalikan Rekonsiliasi',
  RETURN_TRANSIT_IN: 'Transit Retur',
  RETURN_RECEIVED: 'Retur Diterima',
  ADJUSTMENT: 'Penyesuaian',
};

export function formatStockLocation(location: StockLocation | string | null | undefined, fallback = '-'): string {
  if (!location) return fallback;
  return STOCK_LOCATION_LABELS[location as StockLocation] ?? location;
}

export function formatStockSourceType(sourceType: StockLedgerSourceType | string): string {
  return STOCK_SOURCE_TYPE_LABELS[sourceType as StockLedgerSourceType] ?? sourceType;
}
