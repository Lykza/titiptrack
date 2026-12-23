'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Boxes, History, Plus, Search } from 'lucide-react';
import { HistoryIcon, InventoryIcon, ReturnsIcon } from '@/components/icons/duotone-icons';
import { Alert } from '@/components/ui/alert';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import type { StockLedgerSourceType, StockLocation } from '@/db/schema';
import {
  STOCK_LOCATION_LABELS,
  STOCK_SOURCE_TYPE_LABELS,
} from '@/modules/inventory/domain/labels';
import { formatBusinessDateTime } from '@/lib/date';
import { formatQuantity } from '@/lib/money';
import type {
  InventoryPositionsResult,
  PartnerStockPosition,
  ProducerProductStockSummary,
  StockLedgerEntryView,
} from '@/modules/inventory/application/inventory-service';
import {
  StockAdjustmentDialog,
  type InventoryPartnerOption,
  type InventoryProductOption,
} from './stock-adjustment-dialog';

interface InventoryManagerProps {
  initialPositions: InventoryPositionsResult;
  initialLedger: StockLedgerEntryView[];
  partners: InventoryPartnerOption[];
  products: InventoryProductOption[];
}

type InventoryTab = 'PARTNER_POSITIONS' | 'PRODUCER_SUMMARY' | 'LEDGER';

const sourceTypeLabels: Record<StockLedgerSourceType, { label: string; tone: BadgeTone }> = {
  CONSIGNMENT: { label: STOCK_SOURCE_TYPE_LABELS.CONSIGNMENT, tone: 'primary' },
  CONSIGNMENT_REVERSAL: { label: STOCK_SOURCE_TYPE_LABELS.CONSIGNMENT_REVERSAL, tone: 'warning' },
  RECONCILIATION_SALE: { label: STOCK_SOURCE_TYPE_LABELS.RECONCILIATION_SALE, tone: 'success' },
  RECONCILIATION_DAMAGED: { label: STOCK_SOURCE_TYPE_LABELS.RECONCILIATION_DAMAGED, tone: 'danger' },
  RECONCILIATION_LOST: { label: STOCK_SOURCE_TYPE_LABELS.RECONCILIATION_LOST, tone: 'danger' },
  RECONCILIATION_REVERSAL: { label: STOCK_SOURCE_TYPE_LABELS.RECONCILIATION_REVERSAL, tone: 'warning' },
  RETURN_TRANSIT_IN: { label: STOCK_SOURCE_TYPE_LABELS.RETURN_TRANSIT_IN, tone: 'info' },
  RETURN_RECEIVED: { label: STOCK_SOURCE_TYPE_LABELS.RETURN_RECEIVED, tone: 'success' },
  ADJUSTMENT: { label: STOCK_SOURCE_TYPE_LABELS.ADJUSTMENT, tone: 'neutral' },
};

const locationLabels: Record<StockLocation, string> = STOCK_LOCATION_LABELS;

export function InventoryManager({
  initialPositions,
  initialLedger,
  partners,
  products,
}: InventoryManagerProps) {
  const [positions, setPositions] = React.useState<InventoryPositionsResult>(initialPositions);
  const [ledger, setLedger] = React.useState<StockLedgerEntryView[]>(initialLedger);
  const [activeTab, setActiveTab] = React.useState<InventoryTab>('PARTNER_POSITIONS');

  const [search, setSearch] = React.useState('');
  const [partnerFilter, setPartnerFilter] = React.useState('ALL');
  const [productFilter, setProductFilter] = React.useState('ALL');
  const [onlyNonZero, setOnlyNonZero] = React.useState(true);

  const [locationFilter, setLocationFilter] = React.useState<'ALL' | StockLocation>('ALL');
  const [sourceTypeFilter, setSourceTypeFilter] = React.useState<'ALL' | StockLedgerSourceType>(
    'ALL'
  );
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');

  const [adjustOpen, setAdjustOpen] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [loadingLedger, setLoadingLedger] = React.useState(false);
  const [ledgerError, setLedgerError] = React.useState<string | null>(null);

  const filteredPartnerPositions = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return positions.partnerPositions.filter((row) => {
      if (partnerFilter !== 'ALL' && row.partnerId !== partnerFilter) return false;
      if (productFilter !== 'ALL' && row.productId !== productFilter) return false;
      if (onlyNonZero && row.partnerQuantity === 0 && row.returnTransitQuantity === 0) {
        return false;
      }
      if (!q) return true;
      return (
        row.partnerName.toLowerCase().includes(q) ||
        row.productName.toLowerCase().includes(q) ||
        (row.productSku?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [positions.partnerPositions, partnerFilter, productFilter, onlyNonZero, search]);

  const filteredProducerSummaries = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return positions.producerSummaries.filter((row) => {
      if (productFilter !== 'ALL' && row.productId !== productFilter) return false;
      if (!q) return true;
      return (
        row.productName.toLowerCase().includes(q) ||
        (row.productSku?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [positions.producerSummaries, productFilter, search]);

  async function refreshAll() {
    const [posRes, ledRes] = await Promise.all([
      fetch('/api/inventory/positions'),
      fetch('/api/inventory/ledger'),
    ]);
    if (posRes.ok) {
      setPositions(await posRes.json());
    }
    if (ledRes.ok) {
      const data = await ledRes.json();
      setLedger(data.entries);
    }
  }

  async function applyLedgerFilters() {
    setLoadingLedger(true);
    setLedgerError(null);
    try {
      const params = new URLSearchParams();
      if (partnerFilter !== 'ALL') params.set('partnerId', partnerFilter);
      if (productFilter !== 'ALL') params.set('productId', productFilter);
      if (locationFilter !== 'ALL') params.set('location', locationFilter);
      if (sourceTypeFilter !== 'ALL') params.set('sourceType', sourceTypeFilter);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await fetch(`/api/inventory/ledger?${params.toString()}`);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setLedgerError(data?.error?.message || 'Gagal memuat riwayat mutasi stok.');
        return;
      }
      setLedger(data.entries);
    } catch {
      setLedgerError('Koneksi gagal saat memuat riwayat mutasi stok.');
    } finally {
      setLoadingLedger(false);
    }
  }

  const partnerColumns: TableColumn<PartnerStockPosition>[] = [
    {
      key: 'partner',
      header: 'Toko Mitra',
      render: (row) => (
        <Link href={`/partners/${row.partnerId}`} className="font-medium text-[#0D9488] hover:underline">
          {row.partnerName}
        </Link>
      ),
    },
    {
      key: 'product',
      header: 'Produk',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">{row.productName}</p>
          <p className="text-xs text-[#475569]">
            {row.productSku ? `SKU ${row.productSku} · ` : ''}
            {row.productUnit}
          </p>
        </div>
      ),
    },
    {
      key: 'partnerQty',
      header: 'Stok Mitra',
      align: 'right',
      render: (row) => (
        <span className="font-semibold text-[#0F172A]">
          {formatQuantity(row.partnerQuantity)} {row.productUnit}
        </span>
      ),
    },
    {
      key: 'transitQty',
      header: 'Transit Retur',
      align: 'right',
      render: (row) =>
        row.returnTransitQuantity > 0 ? (
          <Badge tone="warning" showIcon={false}>
            {formatQuantity(row.returnTransitQuantity)} {row.productUnit}
          </Badge>
        ) : (
          <span className="text-[#94A3B8]">0 {row.productUnit}</span>
        ),
    },
    {
      key: 'lastMoved',
      header: 'Pergerakan Terakhir',
      render: (row) => (
        <span className="text-xs text-[#475569]">{formatBusinessDateTime(row.lastOccurredAt)}</span>
      ),
    },
  ];

  const producerColumns: TableColumn<ProducerProductStockSummary>[] = [
    {
      key: 'product',
      header: 'Produk',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">{row.productName}</p>
          <p className="text-xs text-[#475569]">
            {row.productSku ? `SKU ${row.productSku} · ` : ''}
            Satuan {row.productUnit}
          </p>
        </div>
      ),
    },
    {
      key: 'consigned',
      header: 'Dititipkan ke Mitra',
      align: 'right',
      render: (row) => `${formatQuantity(row.consignedOutQty)} ${row.productUnit}`,
    },
    {
      key: 'returned',
      header: 'Retur Diterima Produsen',
      align: 'right',
      render: (row) => `${formatQuantity(row.returnedToProducerQty)} ${row.productUnit}`,
    },
    {
      key: 'adjusted',
      header: 'Penyesuaian Produsen',
      align: 'right',
      render: (row) => `${formatQuantity(row.producerAdjustmentNetQty)} ${row.productUnit}`,
    },
    {
      key: 'net',
      header: 'Saldo Mutasi Produsen',
      align: 'right',
      render: (row) => (
        <span className="font-semibold text-[#0F172A]">
          {formatQuantity(row.netProducerMovementQty)} {row.productUnit}
        </span>
      ),
    },
  ];

  const ledgerColumns: TableColumn<StockLedgerEntryView>[] = [
    {
      key: 'occurred',
      header: 'Waktu',
      render: (row) => (
        <span className="text-xs text-[#475569]">{formatBusinessDateTime(row.occurredAt)}</span>
      ),
    },
    {
      key: 'source',
      header: 'Sumber',
      render: (row) => {
        const cfg = sourceTypeLabels[row.sourceType];
        const isConsignment =
          row.sourceType === 'CONSIGNMENT' || row.sourceType === 'CONSIGNMENT_REVERSAL';
        return (
          <div className="space-y-1">
            <Badge tone={cfg.tone} showIcon={false}>
              {cfg.label}
            </Badge>
            {isConsignment && (
              <div>
                <Link
                  href={`/consignments/${row.sourceId}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:underline"
                >
                  <span>Lihat Penitipan</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'partner',
      header: 'Mitra',
      render: (row) =>
        row.partnerName ? (
          <Link href={`/partners/${row.partnerId}`} className="text-[#0D9488] hover:underline">
            {row.partnerName}
          </Link>
        ) : (
          <span className="text-xs text-[#94A3B8]">Produsen</span>
        ),
    },
    {
      key: 'product',
      header: 'Produk',
      render: (row) => row.productName,
    },
    {
      key: 'route',
      header: 'Perpindahan Lokasi',
      render: (row) => (
        <span className="text-xs font-medium text-[#0F172A]">
          {row.locationFrom ? locationLabels[row.locationFrom] : 'EKSTERNAL'} →{' '}
          {row.locationTo ? locationLabels[row.locationTo] : 'KELUAR'}
        </span>
      ),
    },
    {
      key: 'qty',
      header: 'Qty',
      align: 'right',
      render: (row) => (
        <span className="font-semibold">
          {formatQuantity(row.quantity)} {row.productUnit}
        </span>
      ),
    },
    {
      key: 'notes',
      header: 'Catatan / Alasan',
      render: (row) => (
        <div>
          <p className="text-xs text-[#0F172A]">{row.notes || '-'}</p>
          <p className="text-[11px] text-[#94A3B8]">Oleh {row.createdByName}</p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Stok &amp; Mutasi Stok</h1>
        </div>
        <Button onClick={() => setAdjustOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Penyesuaian Stok</span>
        </Button>
      </div>

      {feedback && <Alert tone="success">{feedback}</Alert>}

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total Stok di Mitra"
          value={`${formatQuantity(positions.totals.totalPartnerUnits)} unit`}
          icon={<InventoryIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="primary"
          footer={
            <p className="text-xs text-[#475569]">
              {formatQuantity(positions.totals.activePartnerProductPairs)} pasangan mitra–produk aktif
            </p>
          }
        />
        <KpiCard
          label="Dalam Transit Retur"
          value={`${formatQuantity(positions.totals.totalReturnTransitUnits)} unit`}
          valueClassName="text-[#D97706]"
          icon={<ReturnsIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="warning"
          footer={
            <p className="text-xs text-[#475569]">
              Menunggu penerimaan fisik oleh produsen
            </p>
          }
        />
        <KpiCard
          label="Catatan Mutasi Stok"
          value={`${formatQuantity(ledger.length)} entri`}
          valueClassName="text-[#0D9488]"
          icon={<HistoryIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="primary"
          footer={<p className="text-xs text-[#475569]">Tercatat permanen &amp; dapat diaudit</p>}
        />
      </div>

      <Tabs
        ariaLabel="Tampilan inventaris"
        value={activeTab}
        onChange={(next) => setActiveTab(next as 'PARTNER_POSITIONS' | 'PRODUCER_SUMMARY' | 'LEDGER')}
        items={[
          {
            key: 'PARTNER_POSITIONS',
            label: 'Posisi Stok Mitra',
            count: filteredPartnerPositions.length,
          },
          {
            key: 'PRODUCER_SUMMARY',
            label: 'Ringkasan Produsen',
            count: filteredProducerSummaries.length,
          },
          { key: 'LEDGER', label: 'Riwayat Mutasi Stok', count: ledger.length },
        ]}
      />

      {activeTab === 'PARTNER_POSITIONS' && (
        <Card>
          <div className="mb-4 grid gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <Input
                label="Cari Mitra atau Produk"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Nama toko, nama produk, atau SKU"
                className="pl-9"
              />
              <Search
                className="pointer-events-none absolute bottom-2.5 left-3 h-4 w-4 text-[#94A3B8]"
                aria-hidden="true"
              />
            </div>
            <Select
              label="Toko Mitra"
              value={partnerFilter}
              onChange={(e) => setPartnerFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua Mitra' },
                ...partners.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <Select
              label="Produk"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua Produk' },
                ...products.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
          </div>

          <div className="mb-4 flex items-center gap-2">
            <input
              id="only-nonzero-toggle"
              type="checkbox"
              checked={onlyNonZero}
              onChange={(e) => setOnlyNonZero(e.target.checked)}
              className="h-4 w-4 rounded border-[#D7E8E5] accent-[#0D9488] text-[#0D9488] focus:ring-[#0D9488]"
            />
            <label htmlFor="only-nonzero-toggle" className="text-sm text-[#475569]">
              Tampilkan hanya stok mitra atau transit retur lebih dari 0
            </label>
          </div>

          {filteredPartnerPositions.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title="Belum ada posisi stok mitra"
              description="Stok mitra bertambah otomatis saat transaksi penitipan barang dikonfirmasi atau melalui penyesuaian stok."
            />
          ) : (
            <DataTable
              columns={partnerColumns}
              rows={filteredPartnerPositions}
              rowKey={(r) => `${r.partnerId}-${r.productId}`}
              mobileSummary={(r) => (
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[#0F172A]">{r.partnerName}</p>
                      <p className="text-xs text-[#475569]">{r.productName}</p>
                    </div>
                    <Badge tone="primary" showIcon={false}>
                      {formatQuantity(r.partnerQuantity)} {r.productUnit}
                    </Badge>
                  </div>
                  {r.returnTransitQuantity > 0 && (
                    <p className="text-xs text-[#B45309]">
                      Transit Retur: {formatQuantity(r.returnTransitQuantity)} {r.productUnit}
                    </p>
                  )}
                </div>
              )}
            />
          )}
        </Card>
      )}

      {activeTab === 'PRODUCER_SUMMARY' && (
        <Card
          title="Ringkasan Pergerakan Stok Produsen"
          description="Akumulasi barang keluar untuk konsinyasi, retur yang telah diterima produsen, dan penyesuaian stok di lokasi produsen."
        >
          {filteredProducerSummaries.length === 0 ? (
            <EmptyState
              icon={Boxes}
              title="Belum ada pergerakan stok produsen"
              description="Pergerakan stok di produsen tercatat saat penitipan dikonfirmasi, retur diterima, atau penyesuaian stok produsen dibuat."
            />
          ) : (
            <DataTable
              columns={producerColumns}
              rows={filteredProducerSummaries}
              rowKey={(r) => r.productId}
            />
          )}
        </Card>
      )}

      {activeTab === 'LEDGER' && (
        <Card>
          {ledgerError && (
            <Alert tone="danger" className="mb-4">
              {ledgerError}
            </Alert>
          )}
          <div className="mb-4 grid gap-3 md:grid-cols-3">
            <Select
              label="Toko Mitra"
              value={partnerFilter}
              onChange={(e) => setPartnerFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua Mitra' },
                ...partners.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <Select
              label="Produk"
              value={productFilter}
              onChange={(e) => setProductFilter(e.target.value)}
              options={[
                { value: 'ALL', label: 'Semua Produk' },
                ...products.map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <Select
              label="Lokasi Terkait"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value as 'ALL' | StockLocation)}
              options={[
                { value: 'ALL', label: 'Semua Lokasi' },
                { value: 'PARTNER', label: 'Toko Mitra' },
                { value: 'RETURN_TRANSIT', label: 'Transit Retur' },
                { value: 'PRODUCER', label: 'Produsen' },
              ]}
            />
            <Select
              label="Jenis Sumber"
              value={sourceTypeFilter}
              onChange={(e) =>
                setSourceTypeFilter(e.target.value as 'ALL' | StockLedgerSourceType)
              }
              options={[
                { value: 'ALL', label: 'Semua Sumber' },
                { value: 'CONSIGNMENT', label: 'Penitipan' },
                { value: 'CONSIGNMENT_REVERSAL', label: 'Pembalikan Penitipan' },
                { value: 'ADJUSTMENT', label: 'Penyesuaian Stok' },
                { value: 'RECONCILIATION_SALE', label: 'Penjualan Rekonsiliasi' },
                { value: 'RETURN_TRANSIT_IN', label: 'Transit Retur' },
                { value: 'RETURN_RECEIVED', label: 'Retur Diterima' },
              ]}
            />
            <Input
              label="Dari Tanggal"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input
                  label="Sampai Tanggal"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </div>
              <Button variant="secondary" loading={loadingLedger} onClick={applyLedgerFilters}>
                Terapkan
              </Button>
            </div>
          </div>

          {ledger.length === 0 ? (
            <EmptyState
              icon={History}
              title="Belum ada riwayat mutasi stok"
              description="Setiap konfirmasi penitipan, pembalikan, atau penyesuaian stok tercatat secara permanen di sini."
            />
          ) : (
            <DataTable
              columns={ledgerColumns}
              rows={ledger}
              rowKey={(r) => r.id}
              mobileSummary={(r) => (
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <Badge tone={sourceTypeLabels[r.sourceType].tone} showIcon={false}>
                      {sourceTypeLabels[r.sourceType].label}
                    </Badge>
                    <span className="font-semibold text-[#0F172A] tabular-nums">
                      {formatQuantity(r.quantity)} {r.productUnit}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[#0F172A]">
                    {r.productName} {r.partnerName ? `· ${r.partnerName}` : '· Produsen'}
                  </p>
                  <p className="text-xs text-[#475569]">
                    {r.locationFrom ? locationLabels[r.locationFrom] : 'EKSTERNAL'} →{' '}
                    {r.locationTo ? locationLabels[r.locationTo] : 'KELUAR'} ·{' '}
                    {formatBusinessDateTime(r.occurredAt)}
                  </p>
                  {r.notes && <p className="text-xs text-[#475569]">{r.notes}</p>}
                </div>
              )}
            />
          )}
        </Card>
      )}

      <StockAdjustmentDialog
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        partners={partners}
        products={products}
        onSuccess={async () => {
          await refreshAll();
          setFeedback('Penyesuaian stok berhasil dicatat ke riwayat mutasi stok dan aktivitas audit.');
        }}
      />
    </div>
  );
}
