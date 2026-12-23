'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, Boxes, Plus, Search, Truck } from 'lucide-react';
import type { ProductRecord } from '@/db/schema';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateRangeFields } from '@/components/ui/date-range-filter';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PaginationBar } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { formatBusinessDate } from '@/lib/date';
import { formatIdr, formatQuantity } from '@/lib/money';
import { DEFAULT_PAGE_SIZE, matchesDateRange, paginateItems } from '@/lib/pagination';
import type {
  ConsignmentDetailView,
  ConsignmentListItem,
  ConsignmentStatus,
} from '@/modules/consignments/application/consignment-service';
import { BatchConsignmentPanel } from './batch-consignment-panel';
import {
  ConsignmentFormPanel,
  type ConsignmentPartnerOption,
} from './consignment-form-panel';
import { ConsignmentStatusBadge } from './consignment-status-badge';

interface ConsignmentsManagerProps {
  initialConsignments: ConsignmentListItem[];
  partners: ConsignmentPartnerOption[];
  activeProducts: ProductRecord[];
}

export function ConsignmentsManager({
  initialConsignments,
  partners,
  activeProducts,
}: ConsignmentsManagerProps) {
  const [rows, setRows] = React.useState<ConsignmentListItem[]>(initialConsignments);
  const [search, setSearch] = React.useState('');
  const [partnerFilter, setPartnerFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | ConsignmentStatus>('ALL');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const [createMode, setCreateMode] = React.useState<'NONE' | 'SINGLE' | 'BATCH'>('NONE');
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const hasActiveFilter =
    search.trim() !== '' ||
    partnerFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    dateFrom !== '' ||
    dateTo !== '';

  function handleResetFilters() {
    setSearch('');
    setPartnerFilter('ALL');
    setStatusFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (partnerFilter !== 'ALL' && row.partnerId !== partnerFilter) return false;
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!matchesDateRange(row.consignmentDate, dateFrom, dateTo)) return false;
      if (!q) return true;
      return (
        (row.referenceNumber?.toLowerCase().includes(q) ?? false) ||
        row.partnerName.toLowerCase().includes(q) ||
        row.notes.toLowerCase().includes(q)
      );
    });
  }, [rows, search, partnerFilter, statusFilter, dateFrom, dateTo]);

  const paginated = React.useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  async function refreshList() {
    const res = await fetch('/api/consignments');
    if (res.ok) {
      const data = await res.json();
      setRows(data.consignments);
    }
  }

  async function handleCreated(detail: ConsignmentDetailView) {
    setCreateMode('NONE');
    await refreshList();
    if (detail.consignment.status === 'CONFIRMED') {
      setFeedback(
        `Penitipan ${detail.consignment.referenceNumber} berhasil dikonfirmasi dan stok mitra telah ditambahkan.`
      );
    } else {
      setFeedback('Draft penitipan berhasil disimpan.');
    }
  }

  async function handleBatchCreated(details: ConsignmentDetailView[]) {
    setCreateMode('NONE');
    await refreshList();
    const confirmedRefs = details
      .filter((d) => d.consignment.status === 'CONFIRMED' && d.consignment.referenceNumber)
      .map((d) => d.consignment.referenceNumber!);

    if (confirmedRefs.length > 0) {
      setFeedback(
        `${confirmedRefs.length} penitipan berhasil dikonfirmasi (${confirmedRefs.join(', ')}) dan stok masing-masing mitra telah ditambahkan.`
      );
    } else {
      setFeedback(`${details.length} draft penitipan berhasil disimpan.`);
    }
  }

  const columns: TableColumn<ConsignmentListItem>[] = [
    {
      key: 'reference',
      header: 'Referensi',
      render: (row) => (
        <Link
          href={`/consignments/${row.id}`}
          className="font-medium text-[#0D9488] hover:underline"
        >
          {row.referenceNumber ?? 'Draft (Belum Terbit)'}
        </Link>
      ),
    },
    {
      key: 'date',
      header: 'Tanggal',
      render: (row) => formatBusinessDate(row.consignmentDate),
    },
    {
      key: 'partner',
      header: 'Toko Mitra',
      render: (row) => (
        <Link href={`/partners/${row.partnerId}`} className="text-[#0F172A] hover:underline">
          {row.partnerName}
        </Link>
      ),
    },
    {
      key: 'qty',
      header: 'Total Unit',
      align: 'right',
      render: (row) => `${formatQuantity(row.totalQuantity)} (${row.itemCount} item)`,
    },
    {
      key: 'gross',
      header: 'Est. Nilai Jual',
      align: 'right',
      render: (row) => formatIdr(row.estimatedGrossTotal),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <ConsignmentStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <Link
          href={`/consignments/${row.id}`}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#0D9488] hover:underline"
        >
          <span>Detail</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Penitipan Barang</h1>
        </div>
        {createMode === 'NONE' && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              disabled={activeProducts.length === 0}
              onClick={() => setCreateMode('BATCH')}
            >
              <Boxes className="h-4 w-4" aria-hidden="true" />
              <span>Distribusi 1 Produk</span>
            </Button>
            <Button onClick={() => setCreateMode('SINGLE')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Catat Penitipan</span>
            </Button>
          </div>
        )}
      </div>

      {feedback && <Alert tone="success">{feedback}</Alert>}

      {createMode === 'SINGLE' && (
        <ConsignmentFormPanel
          partners={partners}
          onCancel={() => setCreateMode('NONE')}
          onSaved={handleCreated}
        />
      )}

      {createMode === 'BATCH' && (
        <BatchConsignmentPanel
          products={activeProducts}
          onCancel={() => setCreateMode('NONE')}
          onSaved={handleBatchCreated}
        />
      )}

      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative sm:col-span-2">
            <Input
              label="Cari Referensi / Mitra / Catatan"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Contoh: TTP-202612 atau nama toko"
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
            onChange={(e) => {
              setPartnerFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'Semua Mitra' },
              ...partners.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <Select
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | ConsignmentStatus);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'DRAFT', label: 'Draft' },
              { value: 'CONFIRMED', label: 'Terkonfirmasi' },
              { value: 'REVERSED', label: 'Dibalikkan' },
              { value: 'CANCELLED', label: 'Dibatalkan' },
            ]}
          />
          <DateRangeFields
            dateFrom={dateFrom}
            dateTo={dateTo}
            onDateFromChange={(v) => {
              setDateFrom(v);
              setPage(1);
            }}
            onDateToChange={(v) => {
              setDateTo(v);
              setPage(1);
            }}
            hasActiveFilter={hasActiveFilter}
            onReset={handleResetFilters}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Truck}
            title={hasActiveFilter ? 'Tidak ada penitipan yang cocok' : 'Belum ada catatan penitipan'}
            description={
              hasActiveFilter
                ? 'Ubah filter tanggal, status, atau kata kunci pencarian.'
                : 'Catat transaksi penitipan pertama untuk mengirim barang ke toko mitra dan mencatat pergerakan stok.'
            }
            action={
              hasActiveFilter ? (
                <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                  Reset Filter
                </Button>
              ) : (
                createMode === 'NONE' && (
                  <Button size="sm" onClick={() => setCreateMode('SINGLE')}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Catat Penitipan</span>
                  </Button>
                )
              )
            }
          />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={paginated.pagedItems}
              rowKey={(r) => r.id}
              mobileSummary={(row) => (
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/consignments/${row.id}`}
                        className="text-sm font-semibold text-[#0D9488] hover:underline"
                      >
                        {row.referenceNumber ?? 'Draft (Belum Terbit)'}
                      </Link>
                      <p className="text-xs text-[#475569]">
                        {row.partnerName} · {formatBusinessDate(row.consignmentDate)}
                      </p>
                    </div>
                    <ConsignmentStatusBadge status={row.status} />
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#475569] tabular-nums">
                    <span>
                      {formatQuantity(row.totalQuantity)} unit ({row.itemCount} item)
                    </span>
                    <span className="font-semibold text-[#0F172A]">
                      {formatIdr(row.estimatedGrossTotal)}
                    </span>
                  </div>
                </div>
              )}
            />
            <PaginationBar
              currentPage={paginated.currentPage}
              totalPages={paginated.totalPages}
              totalItems={paginated.totalItems}
              startItem={paginated.startItem}
              endItem={paginated.endItem}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          </>
        )}
      </Card>
    </div>
  );
}
