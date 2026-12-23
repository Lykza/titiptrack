'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, Pencil, RotateCcw, XCircle } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { formatBusinessDate, formatBusinessDateTime } from '@/lib/date';
import { formatBps, formatIdr, formatQuantity } from '@/lib/money';
import type {
  ConsignmentDetailItem,
  ConsignmentDetailView,
} from '@/modules/consignments/application/consignment-service';
import {
  formatStockLocation,
  formatStockSourceType,
} from '@/modules/inventory/domain/labels';
import {
  ConsignmentFormPanel,
  type ConsignmentPartnerOption,
} from './consignment-form-panel';
import { ConsignmentStatusBadge } from './consignment-status-badge';

interface ConsignmentDetailViewProps {
  initialDetail: ConsignmentDetailView;
  partners: ConsignmentPartnerOption[];
}

export function ConsignmentDetailViewClient({
  initialDetail,
  partners,
}: ConsignmentDetailViewProps) {
  const [detail, setDetail] = React.useState<ConsignmentDetailView>(initialDetail);
  const [editing, setEditing] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [reverseOpen, setReverseOpen] = React.useState(false);
  const [reverseReason, setReverseReason] = React.useState('');
  const [actionLoading, setActionLoading] = React.useState(false);

  const { consignment, partner, items, totals, ledgerEntries } = detail;
  const firstSnapshot = items[0]?.agreementSnapshot ?? null;

  async function runAction(
    url: string,
    body?: unknown,
    successMsg?: string,
    closeModal?: () => void
  ) {
    setActionLoading(true);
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
      setDetail(data as ConsignmentDetailView);
      closeModal?.();
      if (successMsg) {
        setFeedback({ tone: 'success', message: successMsg });
      }
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat memproses tindakan.' });
    } finally {
      setActionLoading(false);
    }
  }

  const itemColumns: TableColumn<ConsignmentDetailItem>[] = [
    {
      key: 'product',
      header: 'Produk',
      render: (item) => (
        <div>
          <p className="font-medium text-[#0F172A]">{item.productName}</p>
          <p className="text-xs text-[#475569]">
            {item.productSku ? `SKU ${item.productSku} · ` : ''}
            Satuan {item.productUnit}
            {item.lineNotes ? ` · ${item.lineNotes}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'quantity',
      header: 'Jumlah',
      align: 'right',
      render: (item) => `${formatQuantity(item.quantity)} ${item.productUnit}`,
    },
    {
      key: 'price',
      header: 'Harga Snapshot',
      align: 'right',
      render: (item) => formatIdr(item.sellingPriceSnapshot),
    },
    {
      key: 'commission',
      header: 'Komisi Snapshot',
      align: 'right',
      render: (item) => formatBps(item.commissionBpsSnapshot),
    },
    {
      key: 'gross',
      header: 'Est. Nilai Jual',
      align: 'right',
      render: (item) => formatIdr(item.estimatedGross),
    },
    {
      key: 'net',
      header: 'Est. Bersih',
      align: 'right',
      render: (item) => (
        <span className="font-medium text-[#0F172A]">{formatIdr(item.estimatedNet)}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/consignments"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Daftar Penitipan</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-[#0F172A]">
              {consignment.referenceNumber ?? 'Draft Penitipan'}
            </h1>
            <ConsignmentStatusBadge status={consignment.status} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {consignment.status === 'DRAFT' && !editing && (
            <>
              <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ubah Draft</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={() => setCancelOpen(true)}>
                <XCircle className="h-3.5 w-3.5 text-[#DC2626]" aria-hidden="true" />
                <span>Batalkan Draft</span>
              </Button>
              <Button size="sm" onClick={() => setConfirmOpen(true)}>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Konfirmasi Penitipan</span>
              </Button>
            </>
          )}
          {consignment.status === 'CONFIRMED' && (
            <Button variant="destructive" size="sm" onClick={() => setReverseOpen(true)}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Balikkan Penitipan</span>
            </Button>
          )}
        </div>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      {consignment.status === 'REVERSED' && consignment.reversalReason && (
        <Alert tone="danger" title="Transaksi Telah Dibalikkan">
          Alasan: {consignment.reversalReason}
          {consignment.reversedAt
            ? ` · Waktu pembalikan: ${formatBusinessDateTime(consignment.reversedAt)}`
            : ''}
        </Alert>
      )}

      {editing && consignment.status === 'DRAFT' && (
        <ConsignmentFormPanel
          partners={partners}
          initialDraft={detail}
          onCancel={() => setEditing(false)}
          onSaved={(updated) => {
            setDetail(updated);
            setEditing(false);
            setFeedback({
              tone: 'success',
              message:
                updated.consignment.status === 'CONFIRMED'
                  ? `Penitipan ${updated.consignment.referenceNumber} berhasil dikonfirmasi.`
                  : 'Perubahan draft berhasil disimpan.',
            });
          }}
        />
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Informasi Transaksi">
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
              <dt className="text-[#475569]">Tanggal Penitipan</dt>
              <dd className="font-medium text-[#0F172A]">
                {formatBusinessDate(consignment.consignmentDate)}
              </dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-[#475569]">Dibuat</dt>
              <dd className="text-[#0F172A]">{formatBusinessDateTime(consignment.createdAt)}</dd>
            </div>
            {consignment.confirmedAt && (
              <div className="flex justify-between gap-4">
                <dt className="text-[#475569]">Dikonfirmasi</dt>
                <dd className="text-[#0F172A]">{formatBusinessDateTime(consignment.confirmedAt)}</dd>
              </div>
            )}
            {consignment.notes && (
              <div className="border-t border-[#E2E8F0] pt-2">
                <dt className="text-xs text-[#475569]">Catatan</dt>
                <dd className="mt-0.5 text-[#0F172A]">{consignment.notes}</dd>
              </div>
            )}
          </dl>
        </Card>

        <Card title="Snapshot Ketentuan Kesepakatan">
          {firstSnapshot ? (
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[#475569]">Versi Kesepakatan</dt>
                <dd className="font-medium text-[#0F172A]">
                  Versi v{firstSnapshot.agreementVersionNumber}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#475569]">Pola Pembayaran</dt>
                <dd>
                  <Badge tone="primary" showIcon={false}>
                    {firstSnapshot.paymentMode === 'PER_RECONCILIATION'
                      ? 'Per Rekonsiliasi'
                      : 'Gabungan'}
                  </Badge>
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#475569]">Tanggung Jawab Rusak</dt>
                <dd className="font-medium text-[#0F172A]">
                  {firstSnapshot.damageResponsibility === 'PARTNER'
                    ? `Toko Mitra (${formatIdr(firstSnapshot.damageChargeValue)}/unit)`
                    : 'Produsen'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[#475569]">Tanggung Jawab Hilang</dt>
                <dd className="font-medium text-[#0F172A]">
                  {firstSnapshot.lossResponsibility === 'PARTNER'
                    ? `Toko Mitra (${formatIdr(firstSnapshot.lossChargeValue)}/unit)`
                    : 'Produsen'}
                </dd>
              </div>
              {firstSnapshot.returnTerms && (
                <div className="border-t border-[#E2E8F0] pt-2">
                  <dt className="text-xs text-[#475569]">Ketentuan Retur</dt>
                  <dd className="mt-0.5 text-[#0F172A]">{firstSnapshot.returnTerms}</dd>
                </div>
              )}
            </dl>
          ) : (
            <p className="text-sm text-[#475569]">Belum ada snapshot ketentuan.</p>
          )}
        </Card>
      </div>

      <Card
        title="Rincian Item &amp; Nilai Snapshot"
        description="Harga dan komisi terkunci dari snapshot saat transaksi dibuat/dikonfirmasi."
      >
        <DataTable
          columns={itemColumns}
          rows={items}
          rowKey={(item) => item.id}
          mobileSummary={(item) => (
            <div className="space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <p className="font-medium text-[#0F172A]">{item.productName}</p>
                <span className="text-sm font-semibold tabular-nums">
                  {formatQuantity(item.quantity)} {item.productUnit}
                </span>
              </div>
              <p className="text-xs text-[#475569] tabular-nums">
                Harga {formatIdr(item.sellingPriceSnapshot)} · Komisi{' '}
                {formatBps(item.commissionBpsSnapshot)}
              </p>
              <div className="flex justify-between text-xs font-medium text-[#0F172A] tabular-nums">
                <span>Est. Bruto: {formatIdr(item.estimatedGross)}</span>
                <span>Est. Bersih: {formatIdr(item.estimatedNet)}</span>
              </div>
            </div>
          )}
        />

        <div className="mt-4 grid gap-3 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-[#475569]">Total Kuantitas</p>
            <p className="text-base font-semibold text-[#0F172A] tabular-nums">
              {formatQuantity(totals.totalQuantity)} unit
            </p>
          </div>
          <div>
            <p className="text-xs text-[#475569]">Est. Nilai Jual (Jika Habis)</p>
            <p className="text-base font-semibold text-[#0F172A] tabular-nums">
              {formatIdr(totals.estimatedGrossTotal)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#475569]">Est. Komisi Mitra</p>
            <p className="text-base font-semibold text-[#475569] tabular-nums">
              {formatIdr(totals.estimatedCommissionTotal)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#475569]">Est. Bersih Produsen</p>
            <p className="text-base font-semibold text-[#16A34A] tabular-nums">
              {formatIdr(totals.estimatedNetTotal)}
            </p>
          </div>
        </div>
      </Card>

      <Card
        title="Jejak Pergerakan Mutasi Stok"
        description="Catatan pergerakan stok permanen yang dihasilkan oleh transaksi ini."
      >
        {ledgerEntries.length === 0 ? (
          <p className="text-sm text-[#475569]">
            Belum ada pergerakan stok karena transaksi masih berstatus{' '}
            {consignment.status === 'DRAFT'
              ? 'Draft'
              : consignment.status === 'CANCELLED'
                ? 'Dibatalkan'
                : consignment.status === 'REVERSED'
                  ? 'Dibalikkan'
                  : 'Terkonfirmasi'}
            .
          </p>
        ) : (
          <ul className="divide-y divide-[#E2E8F0] text-sm">
            {ledgerEntries.map((entry) => {
              const productLabel =
                items.find((i) => i.productId === entry.productId)?.productName ?? entry.productId;
              return (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <p className="font-medium text-[#0F172A]">
                      {productLabel} · {formatStockLocation(entry.locationFrom)} →{' '}
                      {formatStockLocation(entry.locationTo)}
                    </p>
                    <p className="text-xs text-[#475569]">
                      {formatStockSourceType(entry.sourceType)} ·{' '}
                      {formatBusinessDateTime(entry.occurredAt)}
                      {entry.notes ? ` · ${entry.notes}` : ''}
                    </p>
                  </div>
                  <Badge
                    tone={entry.locationTo === 'PARTNER' ? 'success' : 'warning'}
                    showIcon={false}
                  >
                    {entry.locationTo === 'PARTNER' ? '+' : '-'}
                    {formatQuantity(entry.quantity)}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Konfirmasi Penitipan Barang"
        description="Konfirmasi akan menerbitkan nomor referensi TTP, mengunci snapshot nilai/aturan, dan menambah stok di toko mitra."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmOpen(false)}
              disabled={actionLoading}
            >
              Batal
            </Button>
            <Button
              loading={actionLoading}
              onClick={() =>
                runAction(
                  `/api/consignments/${consignment.id}/confirm`,
                  undefined,
                  'Penitipan berhasil dikonfirmasi dan stok mitra telah bertambah.',
                  () => setConfirmOpen(false)
                )
              }
            >
              Ya, Konfirmasi
            </Button>
          </>
        }
      >
        <p className="text-sm text-[#475569]">
          Total <strong>{formatQuantity(totals.totalQuantity)} unit</strong> untuk{' '}
          <strong>{partner.name}</strong> akan dicatat ke riwayat mutasi stok.
        </p>
      </Dialog>

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Batalkan Draft Penitipan?"
        description="Draft yang dibatalkan tetap tercatat di riwayat dengan status Dibatalkan dan tidak memengaruhi stok."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setCancelOpen(false)}
              disabled={actionLoading}
            >
              Kembali
            </Button>
            <Button
              variant="destructive"
              loading={actionLoading}
              onClick={() =>
                runAction(
                  `/api/consignments/${consignment.id}/cancel`,
                  undefined,
                  'Draft penitipan telah dibatalkan.',
                  () => setCancelOpen(false)
                )
              }
            >
              Ya, Batalkan Draft
            </Button>
          </>
        }
      />

      <Dialog
        open={reverseOpen}
        onClose={() => setReverseOpen(false)}
        title="Balikkan Penitipan Terkonfirmasi"
        description="Transaksi final tidak dihapus. Pembalikan akan membuat mutasi balik (Mitra → Produsen) jika stok mitra masih mencukupi."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setReverseOpen(false)}
              disabled={actionLoading}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              loading={actionLoading}
              disabled={reverseReason.trim().length < 3}
              onClick={() =>
                runAction(
                  `/api/consignments/${consignment.id}/reverse`,
                  { reason: reverseReason.trim() },
                  'Penitipan berhasil dibalikkan dan stok mitra telah dikurangi.',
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
          placeholder="Contoh: Salah input jumlah pengiriman produk A"
          helperText="Minimal 3 karakter. Tercatat pada aktivitas audit dan riwayat mutasi stok."
        />
      </Dialog>
    </div>
  );
}
