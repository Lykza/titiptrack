'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowRight, FileText, Plus } from 'lucide-react';
import { AlertCircleIcon, CheckCircleIcon, InvoicesIcon } from '@/components/icons/duotone-icons';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateRangeFields } from '@/components/ui/date-range-filter';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { PaginationBar } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { formatBusinessDate } from '@/lib/date';
import { formatIdr } from '@/lib/money';
import { DEFAULT_PAGE_SIZE, matchesDateRange, paginateItems } from '@/lib/pagination';
import type {
  InvoiceDetailView,
  InvoiceListItem,
  InvoiceStatus,
} from '@/modules/finance/application/invoice-service';
import { InvoiceFormPanel, type FinancePartnerOption } from './invoice-form-panel';
import { InvoiceStatusBadge } from './invoice-status-badge';

interface InvoicesManagerProps {
  initialInvoices: InvoiceListItem[];
  partners: FinancePartnerOption[];
}

export function InvoicesManager({ initialInvoices, partners }: InvoicesManagerProps) {
  const [rows, setRows] = React.useState<InvoiceListItem[]>(initialInvoices);
  const [partnerFilter, setPartnerFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | InvoiceStatus>('ALL');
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
      if (!matchesDateRange(row.issueDate, dateFrom, dateTo)) return false;
      return true;
    });
  }, [rows, partnerFilter, statusFilter, dateFrom, dateTo]);

  const paginated = React.useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  const kpis = React.useMemo(() => {
    return rows.reduce(
      (acc, inv) => {
        if (inv.status === 'VOIDED' || inv.status === 'DRAFT') return acc;
        return {
          totalBilled: acc.totalBilled + inv.totalAmount,
          totalPaid: acc.totalPaid + inv.paidAmount,
          totalOutstanding: acc.totalOutstanding + inv.outstandingAmount,
        };
      },
      { totalBilled: 0, totalPaid: 0, totalOutstanding: 0 }
    );
  }, [rows]);

  async function refreshList() {
    const res = await fetch('/api/invoices');
    if (res.ok) {
      const data = await res.json();
      setRows(data.invoices);
    }
  }

  async function handleSaved(detail: InvoiceDetailView) {
    setCreating(false);
    await refreshList();
    setFeedback(
      detail.invoice.invoiceNumber
        ? `Tagihan ${detail.invoice.invoiceNumber} berhasil diterbitkan.`
        : 'Draft tagihan berhasil disimpan.'
    );
  }

  const columns: TableColumn<InvoiceListItem>[] = [
    {
      key: 'number',
      header: 'Nomor Tagihan',
      render: (row) => (
        <div>
          <Link
            href={`/invoices/${row.id}`}
            className="font-medium text-[#0D9488] hover:underline"
          >
            {row.invoiceNumber ?? 'Draft (Belum Terbit)'}
          </Link>
          {row.reconciliationReferences.length > 0 && (
            <p className="text-[11px] text-[#475569]">
              {row.reconciliationReferences.join(', ')}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Tanggal',
      render: (row) => (
        <div>
          <p>{formatBusinessDate(row.issueDate)}</p>
          {row.dueDate && (
            <p className="text-[11px] text-[#475569]">
              Jatuh tempo {formatBusinessDate(row.dueDate)}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'partner',
      header: 'Toko Mitra',
      render: (row) => row.partnerName,
    },
    {
      key: 'total',
      header: 'Total Tagihan',
      align: 'right',
      render: (row) => formatIdr(row.totalAmount),
    },
    {
      key: 'paid',
      header: 'Terbayar',
      align: 'right',
      render: (row) => formatIdr(row.paidAmount),
    },
    {
      key: 'outstanding',
      header: 'Sisa Tagihan',
      align: 'right',
      render: (row) => (
        <span className="font-semibold text-[#0F172A]">{formatIdr(row.outstandingAmount)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <InvoiceStatusBadge status={row.status} />,
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <Link
          href={`/invoices/${row.id}`}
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
          <h1 className="text-xl font-semibold text-[#0F172A]">Tagihan (Invoice)</h1>
        </div>
        {!creating && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Buat Tagihan</span>
          </Button>
        )}
      </div>

      {feedback && <Alert tone="success">{feedback}</Alert>}

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Total Tagihan Terbit"
          value={formatIdr(kpis.totalBilled)}
          icon={<InvoicesIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="primary"
        />
        <KpiCard
          label="Total Pembayaran Masuk"
          value={formatIdr(kpis.totalPaid)}
          valueClassName="text-[#16A34A]"
          icon={<CheckCircleIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="success"
        />
        <KpiCard
          label="Total Sisa Tagihan (Outstanding)"
          value={formatIdr(kpis.totalOutstanding)}
          valueClassName="text-[#D97706]"
          icon={<AlertCircleIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="warning"
        />
      </div>

      {creating && (
        <InvoiceFormPanel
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
              setStatusFilter(e.target.value as 'ALL' | InvoiceStatus);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'DRAFT', label: 'Draft' },
              { value: 'ISSUED', label: 'Belum Dibayar' },
              { value: 'PARTIALLY_PAID', label: 'Dibayar Sebagian' },
              { value: 'PAID', label: 'Lunas' },
              { value: 'VOIDED', label: 'Dibatalkan' },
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
            icon={FileText}
            title={hasActiveFilter ? 'Tidak ada tagihan yang cocok' : 'Belum ada tagihan'}
            description={
              hasActiveFilter
                ? 'Ubah filter mitra, status, atau rentang tanggal tagihan.'
                : 'Buat tagihan dari rekonsiliasi final untuk mulai menagih dan mencatat pembayaran toko mitra.'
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
                    <span>Buat Tagihan</span>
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
                        href={`/invoices/${r.id}`}
                        className="font-semibold text-[#0D9488] hover:underline"
                      >
                        {r.invoiceNumber ?? 'Draft (Belum Terbit)'}
                      </Link>
                      <p className="text-xs text-[#475569]">
                        {r.partnerName} · {formatBusinessDate(r.issueDate)}
                      </p>
                    </div>
                    <InvoiceStatusBadge status={r.status} />
                  </div>
                  <div className="flex justify-between text-xs tabular-nums">
                    <span className="text-[#475569]">Total: {formatIdr(r.totalAmount)}</span>
                    <span className="font-semibold text-[#0F172A]">
                      Sisa: {formatIdr(r.outstandingAmount)}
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
