'use client';

import * as React from 'react';
import Link from 'next/link';
import { CreditCard, Plus, RotateCcw } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { DateRangeFields } from '@/components/ui/date-range-filter';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { PaginationBar } from '@/components/ui/pagination';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { formatBusinessDate } from '@/lib/date';
import { formatIdr } from '@/lib/money';
import { DEFAULT_PAGE_SIZE, matchesDateRange, paginateItems } from '@/lib/pagination';
import type { InvoiceListItem } from '@/modules/finance/application/invoice-service';
import type {
  PaymentListItem,
  PaymentStatus,
} from '@/modules/finance/application/payment-service';
import { formatPaymentMethod } from '@/modules/finance/domain/calculations';
import type { FinancePartnerOption } from './invoice-form-panel';
import { PaymentFormPanel } from './payment-form-panel';

interface PaymentsManagerProps {
  initialPayments: PaymentListItem[];
  initialOpenInvoices: InvoiceListItem[];
  partners: FinancePartnerOption[];
  prefillPartnerId?: string;
  prefillInvoiceId?: string;
}

export function PaymentsManager({
  initialPayments,
  initialOpenInvoices,
  partners,
  prefillPartnerId,
  prefillInvoiceId,
}: PaymentsManagerProps) {
  const [rows, setRows] = React.useState<PaymentListItem[]>(initialPayments);
  const [openInvoices, setOpenInvoices] = React.useState<InvoiceListItem[]>(initialOpenInvoices);
  const [partnerFilter, setPartnerFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | PaymentStatus>('ALL');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(DEFAULT_PAGE_SIZE);
  const [creating, setCreating] = React.useState(Boolean(prefillInvoiceId));
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [reverseTarget, setReverseTarget] = React.useState<PaymentListItem | null>(null);
  const [reverseReason, setReverseReason] = React.useState('');
  const [reversing, setReversing] = React.useState(false);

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
      if (!matchesDateRange(row.paymentDate, dateFrom, dateTo)) return false;
      return true;
    });
  }, [rows, partnerFilter, statusFilter, dateFrom, dateTo]);

  const paginated = React.useMemo(
    () => paginateItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  async function refreshAll() {
    const [payRes, invRes] = await Promise.all([fetch('/api/payments'), fetch('/api/invoices')]);
    if (payRes.ok) {
      const data = await payRes.json();
      setRows(data.payments);
    }
    if (invRes.ok) {
      const data = await invRes.json();
      setOpenInvoices(
        (data.invoices as InvoiceListItem[]).filter(
          (i) => i.status === 'ISSUED' || i.status === 'PARTIALLY_PAID'
        )
      );
    }
  }

  async function handleReverse() {
    if (!reverseTarget) return;
    setReversing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/payments/${reverseTarget.id}/reverse`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reverseReason.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data?.error?.message || 'Gagal membalikkan pembayaran.',
        });
        return;
      }
      await refreshAll();
      setReverseTarget(null);
      setReverseReason('');
      setFeedback({
        tone: 'success',
        message: 'Pembayaran berhasil dibalikkan dan saldo tagihan terkait diperbarui.',
      });
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal.' });
    } finally {
      setReversing(false);
    }
  }

  const columns: TableColumn<PaymentListItem>[] = [
    {
      key: 'number',
      header: 'Nomor Pembayaran',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">{row.paymentNumber}</p>
          {row.reference && <p className="text-xs text-[#475569]">Ref: {row.reference}</p>}
        </div>
      ),
    },
    {
      key: 'date',
      header: 'Tanggal & Metode',
      render: (row) => (
        <div>
          <p>{formatBusinessDate(row.paymentDate)}</p>
          <p className="text-xs text-[#475569]">{formatPaymentMethod(row.paymentMethod)}</p>
        </div>
      ),
    },
    {
      key: 'partner',
      header: 'Toko Mitra',
      render: (row) => row.partnerName,
    },
    {
      key: 'allocations',
      header: 'Alokasi Tagihan',
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          {row.allocations.map((a) => (
            <div key={a.id}>
              <Link href={`/invoices/${a.invoiceId}`} className="text-[#0D9488] hover:underline">
                {a.invoiceNumber ?? a.invoiceId}
              </Link>
              <span className="text-[#475569]"> ({formatIdr(a.allocatedAmount)})</span>
            </div>
          ))}
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Nominal',
      align: 'right',
      render: (row) => <span className="font-semibold">{formatIdr(row.amount)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge tone={row.status === 'RECORDED' ? 'success' : 'danger'}>
          {row.status === 'RECORDED' ? 'Tercatat' : 'Dibalikkan'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) =>
        row.status === 'RECORDED' ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setReverseReason('');
              setReverseTarget(row);
            }}
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
            <span>Balikkan</span>
          </Button>
        ) : (
          <span className="text-xs text-[#94A3B8]">Dibalikkan</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Pembayaran &amp; Alokasi</h1>
        </div>
        {!creating && (
          <Button onClick={() => setCreating(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Catat Pembayaran</span>
          </Button>
        )}
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      {creating && (
        <PaymentFormPanel
          partners={partners}
          openInvoices={openInvoices}
          initialPartnerId={prefillPartnerId}
          initialInvoiceId={prefillInvoiceId}
          onCancel={() => setCreating(false)}
          onSaved={async (payment) => {
            setCreating(false);
            await refreshAll();
            setFeedback({
              tone: 'success',
              message: `Pembayaran ${payment.paymentNumber} sebesar ${formatIdr(payment.amount)} berhasil dicatat.`,
            });
          }}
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
              setStatusFilter(e.target.value as 'ALL' | PaymentStatus);
              setPage(1);
            }}
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'RECORDED', label: 'Tercatat' },
              { value: 'REVERSED', label: 'Dibalikkan' },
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
            icon={CreditCard}
            title={hasActiveFilter ? 'Tidak ada pembayaran yang cocok' : 'Belum ada pembayaran tercatat'}
            description={
              hasActiveFilter
                ? 'Ubah filter mitra, status, atau rentang tanggal pembayaran.'
                : 'Catat pembayaran dari toko mitra dan alokasikan ke tagihan yang telah diterbitkan.'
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
                    <span>Catat Pembayaran</span>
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
                      <p className="font-semibold text-[#0F172A]">{r.paymentNumber}</p>
                      <p className="text-xs text-[#475569]">
                        {r.partnerName} · {formatBusinessDate(r.paymentDate)} ({formatPaymentMethod(r.paymentMethod)})
                      </p>
                    </div>
                    <Badge tone={r.status === 'RECORDED' ? 'success' : 'danger'}>
                      {r.status === 'RECORDED' ? 'Tercatat' : 'Dibalikkan'}
                    </Badge>
                  </div>
                  <p className="text-sm font-semibold text-[#0F172A] tabular-nums">
                    {formatIdr(r.amount)}
                  </p>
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

      <Dialog
        open={Boolean(reverseTarget)}
        onClose={() => setReverseTarget(null)}
        title="Balikkan Pembayaran"
        description="Pembayaran tidak dihapus. Pembalikan mengembalikan saldo tagihan terkait sesuai alokasi sebelumnya."
        footer={
          <>
            <Button variant="secondary" onClick={() => setReverseTarget(null)} disabled={reversing}>
              Batal
            </Button>
            <Button
              variant="destructive"
              loading={reversing}
              disabled={reverseReason.trim().length < 3}
              onClick={handleReverse}
            >
              Konfirmasi Pembalikan
            </Button>
          </>
        }
      >
        <Input
          label="Alasan Pembalikan"
          required
          value={reverseReason}
          onChange={(e) => setReverseReason(e.target.value)}
          placeholder="Minimal 3 karakter"
        />
      </Dialog>
    </div>
  );
}
