'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, CreditCard, XCircle } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { DocumentShareCard } from '@/components/documents/document-share-card';
import type { DocumentRecord, InvoiceItemRecord } from '@/db/schema';
import { formatBusinessDate, formatBusinessDateTime } from '@/lib/date';
import { formatIdr, formatQuantity } from '@/lib/money';
import type { InvoiceDetailView } from '@/modules/finance/application/invoice-service';
import { formatPaymentMethod } from '@/modules/finance/domain/calculations';
import { InvoiceStatusBadge } from './invoice-status-badge';

const itemTypeLabels: Record<InvoiceItemRecord['itemType'], string> = {
  NET_SALES: 'Penjualan Bersih',
  DAMAGE_CHARGE: 'Tanggungan Rusak',
  LOSS_CHARGE: 'Tanggungan Hilang',
  ADJUSTMENT: 'Penyesuaian',
};

export function InvoiceDetailViewClient({
  initialDetail,
  initialDocuments,
  defaultWhatsappMessage,
}: {
  initialDetail: InvoiceDetailView;
  initialDocuments: DocumentRecord[];
  defaultWhatsappMessage: string;
}) {
  const [detail, setDetail] = React.useState<InvoiceDetailView>(initialDetail);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [issueOpen, setIssueOpen] = React.useState(false);
  const [voidOpen, setVoidOpen] = React.useState(false);
  const [voidReason, setVoidReason] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const { invoice, partner, items, linkedReconciliations, allocations, paidAmount, outstandingAmount } =
    detail;

  async function runAction(
    url: string,
    body?: unknown,
    successMsg?: string,
    closeModal?: () => void
  ) {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data?.error?.message || 'Gagal memproses tindakan.',
        });
        closeModal?.();
        return;
      }
      setDetail(data as InvoiceDetailView);
      closeModal?.();
      if (successMsg) {
        setFeedback({ tone: 'success', message: successMsg });
      }
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal.' });
    } finally {
      setLoading(false);
    }
  }

  const columns: TableColumn<InvoiceItemRecord>[] = [
    {
      key: 'type',
      header: 'Jenis',
      render: (item) => (
        <Badge tone="neutral" showIcon={false}>
          {itemTypeLabels[item.itemType]}
        </Badge>
      ),
    },
    {
      key: 'desc',
      header: 'Deskripsi',
      render: (item) => item.description,
    },
    {
      key: 'qty',
      header: 'Qty',
      align: 'right',
      render: (item) => formatQuantity(item.quantity),
    },
    {
      key: 'unit',
      header: 'Nilai Satuan',
      align: 'right',
      render: (item) => formatIdr(item.unitValue),
    },
    {
      key: 'amount',
      header: 'Jumlah',
      align: 'right',
      render: (item) => <span className="font-medium">{formatIdr(item.lineAmount)}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/invoices"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Daftar Tagihan</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-[#0F172A]">
              {invoice.invoiceNumber ?? 'Draft Tagihan'}
            </h1>
            <InvoiceStatusBadge status={invoice.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {invoice.status === 'DRAFT' && (
            <Button size="sm" onClick={() => setIssueOpen(true)}>
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Terbitkan Tagihan</span>
            </Button>
          )}
          {(invoice.status === 'ISSUED' || invoice.status === 'PARTIALLY_PAID') && (
            <Link
              href={`/payments?partnerId=${partner.id}&invoiceId=${invoice.id}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#0D9488] px-3 text-xs font-medium text-white hover:bg-[#0F766E]"
            >
              <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Catat Pembayaran</span>
            </Link>
          )}
          {invoice.status !== 'VOIDED' && paidAmount === 0 && (
            <Button variant="secondary" size="sm" onClick={() => setVoidOpen(true)}>
              <XCircle className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
              <span>Batalkan (Void)</span>
            </Button>
          )}
        </div>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      {invoice.status === 'VOIDED' && invoice.voidReason && (
        <Alert tone="danger" title="Tagihan Dibatalkan (Void)">
          Alasan: {invoice.voidReason}
          {invoice.voidedAt ? ` · ${formatBusinessDateTime(invoice.voidedAt)}` : ''}
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Informasi Tagihan">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Toko Mitra</dt>
              <dd className="font-medium text-[#0F172A]">
                <Link href={`/partners/${partner.id}`} className="text-[#0D9488] hover:underline">
                  {partner.name}
                </Link>
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Mode Penagihan</dt>
              <dd className="text-[#0F172A]">
                {invoice.billingMode === 'COMBINED' ? 'Gabungan' : 'Per Rekonsiliasi'}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Tanggal Terbit</dt>
              <dd className="text-[#0F172A]">{formatBusinessDate(invoice.issueDate)}</dd>
            </div>
            {invoice.dueDate && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#475569]">Jatuh Tempo</dt>
                <dd className="text-[#0F172A]">{formatBusinessDate(invoice.dueDate)}</dd>
              </div>
            )}
            <div className="border-t border-[#E2E8F0] pt-2">
              <dt className="text-xs text-[#475569]">Rekonsiliasi Sumber</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {linkedReconciliations.map((rec) => (
                  <Link
                    key={rec.id}
                    href={`/reconciliations/${rec.id}`}
                    className="rounded border border-[#99F6E4] bg-[#E6F7F4] px-2 py-0.5 text-xs font-medium text-[#0F766E] hover:underline"
                  >
                    {rec.referenceNumber ?? rec.id}
                  </Link>
                ))}
              </dd>
            </div>
            {invoice.notes && (
              <div className="border-t border-[#E2E8F0] pt-2">
                <dt className="text-xs text-[#475569]">Catatan</dt>
                <dd className="mt-0.5 text-[#0F172A]">{invoice.notes}</dd>
              </div>
            )}
          </dl>
        </Card>

        <Card title="Ringkasan Nilai &amp; Saldo">
          <dl className="space-y-2 text-sm tabular-nums">
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Penjualan Kotor</dt>
              <dd>{formatIdr(invoice.subtotalSales)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Komisi Mitra</dt>
              <dd>− {formatIdr(invoice.commissionTotal)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Tanggungan Rusak/Hilang</dt>
              <dd>+ {formatIdr(invoice.additionalCharges)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Penyesuaian</dt>
              <dd>{formatIdr(invoice.adjustments)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-[#E2E8F0] pt-2">
              <dt className="font-semibold text-[#0F172A]">Total Tagihan</dt>
              <dd className="font-semibold text-[#0F172A]">{formatIdr(invoice.totalAmount)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Total Dibayar</dt>
              <dd className="font-medium text-[#16A34A]">− {formatIdr(paidAmount)}</dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-[#E2E8F0] pt-2">
              <dt className="font-semibold text-[#0F172A]">Sisa Tagihan (Outstanding)</dt>
              <dd className="text-base font-semibold text-[#D97706]">
                {formatIdr(outstandingAmount)}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card title="Rincian Item Tagihan">
        <DataTable columns={columns} rows={items} rowKey={(i) => i.id} />
      </Card>

      <DocumentShareCard
        entityType="invoices"
        entityId={invoice.id}
        canGeneratePdf={invoice.status !== 'DRAFT'}
        initialDocuments={initialDocuments}
        partnerName={partner.name}
        partnerWhatsapp={partner.whatsappNumber}
        defaultWhatsappMessage={defaultWhatsappMessage}
      />

      <Card title="Riwayat Alokasi Pembayaran">
        {allocations.length === 0 ? (
          <p className="text-sm text-[#475569]">Belum ada pembayaran dialokasikan ke tagihan ini.</p>
        ) : (
          <ul className="divide-y divide-[#E2E8F0] text-sm">
            {allocations.map((alloc) => (
              <li
                key={alloc.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <p className="font-medium text-[#0F172A]">
                    {alloc.paymentNumber} · {formatPaymentMethod(alloc.paymentMethod)}
                  </p>
                  <p className="text-xs text-[#475569]">
                    {formatBusinessDate(alloc.paymentDate)}
                    {alloc.paymentStatus === 'REVERSED' ? ' (Dibalikkan)' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {alloc.paymentStatus === 'REVERSED' && (
                    <Badge tone="danger" showIcon={false}>
                      Dibalikkan
                    </Badge>
                  )}
                  <span className="font-semibold tabular-nums">
                    {formatIdr(alloc.allocatedAmount)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Dialog
        open={issueOpen}
        onClose={() => setIssueOpen(false)}
        title="Terbitkan Tagihan?"
        description="Nomor INV akan diterbitkan sehingga tagihan dapat menerima alokasi pembayaran."
        footer={
          <>
            <Button variant="secondary" onClick={() => setIssueOpen(false)} disabled={loading}>
              Batal
            </Button>
            <Button
              loading={loading}
              onClick={() =>
                runAction(
                  `/api/invoices/${invoice.id}/issue`,
                  undefined,
                  'Tagihan berhasil diterbitkan.',
                  () => setIssueOpen(false)
                )
              }
            >
              Terbitkan Sekarang
            </Button>
          </>
        }
      />

      <Dialog
        open={voidOpen}
        onClose={() => setVoidOpen(false)}
        title="Batalkan (Void) Tagihan"
        description="Tagihan yang dibatalkan menjadi nonaktif dan rekonsiliasi terkait dapat ditagihkan kembali."
        footer={
          <>
            <Button variant="secondary" onClick={() => setVoidOpen(false)} disabled={loading}>
              Kembali
            </Button>
            <Button
              variant="destructive"
              loading={loading}
              disabled={voidReason.trim().length < 3}
              onClick={() =>
                runAction(
                  `/api/invoices/${invoice.id}/void`,
                  { reason: voidReason.trim() },
                  'Tagihan berhasil dibatalkan (void).',
                  () => {
                    setVoidOpen(false);
                    setVoidReason('');
                  }
                )
              }
            >
              Konfirmasi Void
            </Button>
          </>
        }
      >
        <Input
          label="Alasan Pembatalan"
          required
          value={voidReason}
          onChange={(e) => setVoidReason(e.target.value)}
          placeholder="Minimal 3 karakter"
        />
      </Dialog>
    </div>
  );
}
