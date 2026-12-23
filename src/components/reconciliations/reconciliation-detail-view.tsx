'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Pencil, RotateCcw, XCircle } from 'lucide-react';
import { DocumentShareCard } from '@/components/documents/document-share-card';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DataTable, type TableColumn } from '@/components/ui/table';
import type { DocumentRecord } from '@/db/schema';
import { formatBusinessDate, formatBusinessDateTime } from '@/lib/date';
import { formatBps, formatIdr, formatQuantity } from '@/lib/money';
import type {
  ReconciliationDetailItem,
  ReconciliationDetailView,
} from '@/modules/reconciliations/application/reconciliation-service';
import {
  formatStockLocation,
  formatStockSourceType,
} from '@/modules/inventory/domain/labels';
import {
  ReconciliationFormPanel,
  type ReconciliationPartnerOption,
} from './reconciliation-form-panel';
import { ReconciliationStatusBadge } from './reconciliation-status-badge';

interface ReconciliationDetailViewClientProps {
  initialDetail: ReconciliationDetailView;
  partners: ReconciliationPartnerOption[];
  initialDocuments: DocumentRecord[];
  defaultWhatsappMessage: string;
}

export function ReconciliationDetailViewClient({
  initialDetail,
  partners,
  initialDocuments,
  defaultWhatsappMessage,
}: ReconciliationDetailViewClientProps) {
  const [detail, setDetail] = React.useState<ReconciliationDetailView>(initialDetail);
  const [editing, setEditing] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [finalizeOpen, setFinalizeOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [reverseOpen, setReverseOpen] = React.useState(false);
  const [reverseReason, setReverseReason] = React.useState('');
  const [loading, setLoading] = React.useState(false);

  const { reconciliation, partner, items, totals, returns, ledgerEntries } = detail;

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
      setDetail(data as ReconciliationDetailView);
      closeModal?.();
      if (successMsg) {
        setFeedback({ tone: 'success', message: successMsg });
      }
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat memproses tindakan.' });
    } finally {
      setLoading(false);
    }
  }

  const columns: TableColumn<ReconciliationDetailItem>[] = [
    {
      key: 'product',
      header: 'Produk',
      render: (item) => (
        <div>
          <p className="font-medium text-[#0F172A]">{item.productName}</p>
          <p className="text-xs text-[#475569]">
            Harga {formatIdr(item.sellingPriceSnapshot)} · Komisi{' '}
            {formatBps(item.commissionBpsSnapshot)}
          </p>
        </div>
      ),
    },
    {
      key: 'counts',
      header: 'Tersedia / Sisa / Retur / Rusak / Hilang',
      render: (item) => (
        <span className="text-xs tabular-nums text-[#0F172A]">
          {formatQuantity(item.availableQuantity)} / {formatQuantity(item.physicalRemaining)} /{' '}
          {formatQuantity(item.returnedQuantity)} / {formatQuantity(item.damagedQuantity)} /{' '}
          {formatQuantity(item.lostQuantity)}
        </span>
      ),
    },
    {
      key: 'sold',
      header: 'Terjual',
      align: 'right',
      render: (item) => (
        <span className="font-semibold text-[#0F172A]">
          {formatQuantity(item.soldQuantity)} {item.productUnit}
        </span>
      ),
    },
    {
      key: 'net',
      header: 'Penjualan Bersih',
      align: 'right',
      render: (item) => (
        <div>
          <p>{formatIdr(item.netSales)}</p>
          <p className="text-[11px] text-[#475569]">
            Kotor {formatIdr(item.grossSales)} − Komisi {formatIdr(item.commissionAmount)}
          </p>
        </div>
      ),
    },
    {
      key: 'charges',
      header: 'Tanggungan',
      align: 'right',
      render: (item) => formatIdr(item.damageChargeTotal + item.lossChargeTotal),
    },
    {
      key: 'total',
      header: 'Total Kewajiban',
      align: 'right',
      render: (item) => (
        <span className="font-semibold text-[#16A34A]">{formatIdr(item.totalObligation)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/reconciliations"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Daftar Rekonsiliasi</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-[#0F172A]">
              {reconciliation.referenceNumber ?? 'Draft Rekonsiliasi'}
            </h1>
            <ReconciliationStatusBadge status={reconciliation.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {reconciliation.status === 'DRAFT' && !editing && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ubah Draft</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setCancelOpen(true)}>
                <XCircle className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
                <span>Batalkan Draft</span>
              </Button>
              <Button size="sm" onClick={() => setFinalizeOpen(true)}>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Finalisasi</span>
              </Button>
            </>
          )}
          {reconciliation.status === 'FINAL' && (
            <Button variant="destructive" size="sm" onClick={() => setReverseOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Balikkan Rekonsiliasi</span>
            </Button>
          )}
        </div>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      {reconciliation.status === 'REVERSED' && reconciliation.reversalReason && (
        <Alert tone="danger" title="Rekonsiliasi Telah Dibalikkan">
          Alasan: {reconciliation.reversalReason}
          {reconciliation.reversedAt
            ? ` · Waktu: ${formatBusinessDateTime(reconciliation.reversedAt)}`
            : ''}
        </Alert>
      )}

      {editing && reconciliation.status === 'DRAFT' && (
        <ReconciliationFormPanel
          partners={partners}
          initialDraft={detail}
          onCancel={() => setEditing(false)}
          onSaved={(updated) => {
            setDetail(updated);
            setEditing(false);
            setFeedback({
              tone: 'success',
              message:
                updated.reconciliation.status === 'FINAL'
                  ? `Rekonsiliasi ${updated.reconciliation.referenceNumber} berhasil difinalisasi.`
                  : 'Perubahan draft berhasil disimpan.',
            });
          }}
        />
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Informasi Rekonsiliasi">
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
              <dt className="text-[#475569]">Periode Pemeriksaan</dt>
              <dd className="font-medium text-[#0F172A]">
                {formatBusinessDate(reconciliation.periodStart)} –{' '}
                {formatBusinessDate(reconciliation.periodEnd)}
              </dd>
            </div>
            {reconciliation.finalizedAt && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#475569]">Difinalisasi</dt>
                <dd className="text-[#0F172A]">
                  {formatBusinessDateTime(reconciliation.finalizedAt)}
                </dd>
              </div>
            )}
            {reconciliation.notes && (
              <div className="border-t border-[#E2E8F0] pt-2">
                <dt className="text-xs text-[#475569]">Catatan</dt>
                <dd className="mt-0.5 text-[#0F172A]">{reconciliation.notes}</dd>
              </div>
            )}
          </dl>
        </Card>

        <Card title="Ringkasan Keuangan Rekonsiliasi">
          <dl className="space-y-2 text-sm tabular-nums">
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Penjualan Kotor ({formatQuantity(totals.totalSoldQuantity)} unit)</dt>
              <dd className="font-medium text-[#0F172A]">{formatIdr(totals.totalGrossSales)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Komisi Toko Mitra</dt>
              <dd className="font-medium text-[#475569]">− {formatIdr(totals.totalCommissionAmount)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Penjualan Bersih</dt>
              <dd className="font-semibold text-[#0F172A]">{formatIdr(totals.totalNetSales)}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Tanggungan Rusak / Hilang</dt>
              <dd className="font-medium text-[#D97706]">
                + {formatIdr(totals.totalDamageCharge + totals.totalLossCharge)}
              </dd>
            </div>
            <div className="flex justify-between gap-4 border-t border-[#E2E8F0] pt-2">
              <dt className="font-semibold text-[#0F172A]">Total Kewajiban Mitra</dt>
              <dd className="text-base font-semibold text-[#16A34A]">
                {formatIdr(totals.totalObligation)}
              </dd>
            </div>
          </dl>
        </Card>
      </div>

      <Card title="Rincian Perhitungan Produk">
        <DataTable columns={columns} rows={items} rowKey={(i) => i.id} />
      </Card>

      <DocumentShareCard
        entityType="reconciliations"
        entityId={reconciliation.id}
        canGeneratePdf={reconciliation.status === 'FINAL' || reconciliation.status === 'REVERSED'}
        initialDocuments={initialDocuments}
        partnerName={partner.name}
        partnerWhatsapp={partner.whatsappNumber}
        defaultWhatsappMessage={defaultWhatsappMessage}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Catatan Retur Terkait">
          {returns.length === 0 ? (
            <p className="text-sm text-[#475569]">Tidak ada barang retur pada rekonsiliasi ini.</p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-sm">
              {returns.map((ret) => {
                const prod = items.find((i) => i.id === ret.reconciliationItemId);
                return (
                  <li key={ret.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-medium text-[#0F172A]">
                        {prod?.productName ?? 'Produk'} ({formatQuantity(ret.quantity)} unit)
                      </p>
                      <p className="text-xs text-[#475569]">Kondisi: {ret.condition}</p>
                    </div>
                    <Badge
                      tone={
                        ret.status === 'RECEIVED'
                          ? 'success'
                          : ret.status === 'IN_TRANSIT'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {ret.status === 'RECEIVED'
                        ? 'Diterima Produsen'
                        : ret.status === 'IN_TRANSIT'
                          ? 'Transit Retur'
                          : 'Dibatalkan'}
                    </Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card title="Pergerakan Mutasi Stok">
          {ledgerEntries.length === 0 ? (
            <p className="text-sm text-[#475569]">Belum ada pergerakan stok tercatat.</p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-sm">
              {ledgerEntries.map((entry) => {
                const prod = items.find((i) => i.productId === entry.productId);
                return (
                  <li key={entry.id} className="flex items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-medium text-[#0F172A]">
                        {prod?.productName ?? entry.productId} ·{' '}
                        {formatStockSourceType(entry.sourceType)}
                      </p>
                      <p className="text-xs text-[#475569]">
                        {formatStockLocation(entry.locationFrom, 'Eksternal')} →{' '}
                        {formatStockLocation(entry.locationTo, 'Keluar')} · {entry.notes}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">
                      {formatQuantity(entry.quantity)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Dialog
        open={finalizeOpen}
        onClose={() => setFinalizeOpen(false)}
        title="Finalisasi Rekonsiliasi?"
        description="Nomor referensi REK diterbitkan dan mutasi stok diperbarui."
        footer={
          <>
            <Button variant="secondary" onClick={() => setFinalizeOpen(false)} disabled={loading}>
              Batal
            </Button>
            <Button
              loading={loading}
              onClick={() =>
                runAction(
                  `/api/reconciliations/${reconciliation.id}/finalize`,
                  undefined,
                  'Rekonsiliasi berhasil difinalisasi.',
                  () => setFinalizeOpen(false)
                )
              }
            >
              Ya, Finalisasi
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#475569]">
          Total terjual <strong>{formatQuantity(totals.totalSoldQuantity)} unit</strong> dengan total
          kewajiban <strong>{formatIdr(totals.totalObligation)}</strong>.
        </p>
      </Dialog>

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Batalkan Draft Rekonsiliasi?"
        description="Draft ditandai Dibatalkan dan tidak memengaruhi stok."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelOpen(false)} disabled={loading}>
              Kembali
            </Button>
            <Button
              variant="destructive"
              loading={loading}
              onClick={() =>
                runAction(
                  `/api/reconciliations/${reconciliation.id}/cancel`,
                  undefined,
                  'Draft rekonsiliasi telah dibatalkan.',
                  () => setCancelOpen(false)
                )
              }
            >
              Ya, Batalkan
            </Button>
          </>
        }
      />

      <Dialog
        open={reverseOpen}
        onClose={() => setReverseOpen(false)}
        title="Balikkan Rekonsiliasi Final"
        description="Pembalikan mengembalikan stok terjual/rusak/hilang serta retur transit yang belum diterima kembali ke posisi Toko Mitra."
        footer={
          <>
            <Button variant="secondary" onClick={() => setReverseOpen(false)} disabled={loading}>
              Batal
            </Button>
            <Button
              variant="destructive"
              loading={loading}
              disabled={reverseReason.trim().length < 3}
              onClick={() =>
                runAction(
                  `/api/reconciliations/${reconciliation.id}/reverse`,
                  { reason: reverseReason.trim() },
                  'Rekonsiliasi berhasil dibalikkan.',
                  () => {
                    setReverseOpen(false);
                    setReverseReason('');
                  }
                )
              }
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
          placeholder="Contoh: Salah input hitung sisa fisik"
        />
      </Dialog>
    </div>
  );
}
