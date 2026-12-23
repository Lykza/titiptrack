'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, ClipboardCheck, Plus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateRangeFields } from '@/components/ui/date-range-filter';
import { EmptyState } from '@/components/ui/empty-state';
import { PaginationBar } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { formatBusinessDate } from '@/lib/date';
import { formatIdr, formatQuantity } from '@/lib/money';
import { DEFAULT_PAGE_SIZE, matchesPeriodOverlap, paginateItems } from '@/lib/pagination';
import type {
  ReconciliationDetailView,
  ReconciliationListItem,
  ReconciliationStatus,
} from '@/modules/reconciliations/application/reconciliation-service';
import {
  ReconciliationFormPanel,
  type ReconciliationPartnerOption,
} from './reconciliation-form-panel';
import { ReconciliationStatusBadge } from './reconciliation-status-badge';

interface ReconciliationsManagerProps {
  initialReconciliations: ReconciliationListItem[];
  partners: ReconciliationPartnerOption[];
}

export function ReconciliationsManager({
  initialReconciliations,
  partners,
}: ReconciliationsManagerProps) {
  const [rows, setRows] = React.useState<ReconciliationListItem[]>(initialReconciliations);
  const [partnerFilter, setPartnerFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | ReconciliationStatus>('ALL');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const [creating, setCreating] = React.useState(false);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const hasActiveFilter =
    partnerFilter !== 'ALL' || statusFilter !== 'ALL' || dateFrom !== '' || dateTo !== '';

  function handleResetFilters() {
    setPartnerFilter('ALL');
    setStatusFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  }

  const filtered = React.useMemo(() => {
    return rows.filter((row) => {
      if (partnerFilter !== 'ALL' && row.partnerId !== partnerFilter) return false;
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      if (!matchesPeriodOverlap(row.periodStart, row.periodEnd, dateFrom, dateTo)) return false;
      return true;
    });
  }, [rows, partnerFilter, statusFilter, dateFrom, dateTo]);

  const paginated = React.useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  async function refreshList() {
    const res = await fetch('/api/reconciliations');
    if (res.ok) {
      const data = await res.json();
      setRows(data.reconciliations);
    }
  }

  async function handleSaved(detail: ReconciliationDetailView) {
    setCreating(false);
    await refreshList();
    setFeedback(
      detail.reconciliation.status === 'FINAL'
        ? `Rekonsiliasi ${detail.reconciliation.referenceNumber} berhasil difinalisasi.`
        : 'Draft rekonsiliasi berhasil disimpan.'
    );
  }

  const columns: TableColumn<ReconciliationListItem>[] = [
    {
      key: 'ref',
      header: 'Referensi',
      render: (row) => (
        <Link
          href={`/reconciliations/${row.id}`}
          className="font-medium text-[#0D9488] hover:underline"
        >
          {row.referenceNumber ?? 'Draft (Belum Terbit)'}
        </Link>
      ),
    },
    {
      key: 'period',
      header: 'Periode',
      render: (row) =>
        `${formatBusinessDate(row.periodStart)} – ${formatBusinessDate(row.periodEnd)}`,
    },
    {
      key: 'partner',
      header: 'Toko Mitra',
      render: (row) => row.partnerName,
    },
    {
      key: 'sold',
      header: 'Terjual',
      align: 'right',
      render: (row) => `${formatQuantity(row.totalSoldQuantity)} unit`,
    },
    {
      key: 'returned',
      header: 'Retur / Rusak / Hilang',
      align: 'right',
      render: (row) =>
        `${formatQuantity(row.totalReturnedQuantity)} / ${formatQuantity(row.totalDamagedQuantity)} / ${formatQuantity(row.totalLostQuantity)}`,
    },
    {
      key: 'obligation',
      header: 'Kewajiban Mitra',
      align: 'right',
      render: (row) => (
        <span className="font-semibold text-[#0F172A]">{formatIdr(row.totalObligation)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <ReconciliationStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <Link
          href={`/reconciliations/${row.id}`}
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
          <h1 className="text-xl font-semibold text-[#0F172A]">Rekonsiliasi Stok</h1>
        </div>
        {!creating && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Buat Rekonsiliasi</span>
          </Button>
        )}
      </div>

      {feedback && <Alert tone="success">{feedback}</Alert>}

      {creating && (
        <ReconciliationFormPanel
          partners={partners}
          onCancel={() => setCreating(false)}
          onSaved={handleSaved}
        />
      )}

      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
              setStatusFilter(e.target.value as 'ALL' | ReconciliationStatus);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'DRAFT', label: 'Draft' },
              { value: 'FINAL', label: 'Final' },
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
            icon={ClipboardCheck}
            title={hasActiveFilter ? 'Tidak ada rekonsiliasi yang cocok' : 'Belum ada rekonsiliasi stok'}
            description={
              hasActiveFilter
                ? 'Ubah filter mitra, status, atau rentang tanggal periode.'
                : 'Lakukan pemeriksaan stok fisik untuk menghitung barang terjual, retur, rusak, dan hilang per mitra.'
            }
            action={
              hasActiveFilter ? (
                <Button variant="secondary" size="sm" onClick={handleResetFilters}>
                  Reset Filter
                </Button>
              ) : (
                !creating && (
                  <Button size="sm" onClick={() => setCreating(true)}>
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Buat Rekonsiliasi</span>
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
              mobileSummary={(r) => (
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/reconciliations/${r.id}`}
                        className="font-semibold text-[#0D9488] hover:underline"
                      >
                        {r.referenceNumber ?? 'Draft (Belum Terbit)'}
                      </Link>
                      <p className="text-xs text-[#475569]">
                        {r.partnerName} · {formatBusinessDate(r.periodStart)} –{' '}
                        {formatBusinessDate(r.periodEnd)}
                      </p>
                    </div>
                    <ReconciliationStatusBadge status={r.status} />
                  </div>
                  <div className="flex justify-between text-xs text-[#475569] tabular-nums">
                    <span>Terjual: {formatQuantity(r.totalSoldQuantity)} unit</span>
                    <span className="font-semibold text-[#0F172A]">
                      {formatIdr(r.totalObligation)}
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
