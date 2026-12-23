'use client';

import * as React from 'react';
import Link from 'next/link';
import { CheckCircle2, Plus, RotateCcw, XCircle } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { formatBusinessDateTime } from '@/lib/date';
import { formatQuantity } from '@/lib/money';
import type { ReturnListItem, ReturnStatus } from '@/modules/returns/application/return-service';

interface ReturnPartnerOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface ReturnProductOption {
  id: string;
  name: string;
  unit: string;
  isActive: boolean;
}

interface ReturnsManagerProps {
  initialReturns: ReturnListItem[];
  partners: ReturnPartnerOption[];
  products: ReturnProductOption[];
}

const statusConfig: Record<ReturnStatus, { label: string; tone: BadgeTone }> = {
  IN_TRANSIT: { label: 'Transit Retur', tone: 'warning' },
  RECEIVED: { label: 'Diterima Produsen', tone: 'success' },
  CANCELLED: { label: 'Dibatalkan', tone: 'neutral' },
};

function StandaloneReturnForm({
  partners,
  products,
  onClose,
  onCreated,
}: {
  partners: ReturnPartnerOption[];
  products: ReturnProductOption[];
  onClose: () => void;
  onCreated: () => void | Promise<void>;
}) {
  const activePartners = React.useMemo(() => partners.filter((p) => p.isActive), [partners]);
  const activeProducts = React.useMemo(() => products.filter((p) => p.isActive), [products]);

  const [partnerId, setPartnerId] = React.useState(activePartners[0]?.id || '');
  const [productId, setProductId] = React.useState(activeProducts[0]?.id || '');
  const [quantity, setQuantity] = React.useState('1');
  const [condition, setCondition] = React.useState('Baik / Layak Jual');
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId,
          productId,
          quantity: Number(quantity),
          condition,
          notes,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message || 'Gagal melaporkan retur.');
        return;
      }
      await onCreated();
      onClose();
    } catch {
      setError('Koneksi gagal saat melaporkan retur.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Alert tone="danger">{error}</Alert>}
      <Select
        label="Toko Mitra"
        required
        value={partnerId}
        onChange={(e) => setPartnerId(e.target.value)}
        options={
          activePartners.length > 0
            ? activePartners.map((p) => ({ value: p.id, label: p.name }))
            : [{ value: '', label: 'Belum ada mitra aktif' }]
        }
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Select
            label="Produk"
            required
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            options={
              activeProducts.length > 0
                ? activeProducts.map((p) => ({ value: p.id, label: p.name }))
                : [{ value: '', label: 'Belum ada produk aktif' }]
            }
          />
        </div>
        <Input
          label="Jumlah"
          type="number"
          min={1}
          step={1}
          required
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
      </div>
      <Input
        label="Kondisi Barang Retur"
        required
        value={condition}
        onChange={(e) => setCondition(e.target.value)}
        placeholder="Mis. Baik / Kemasan rusak"
      />
      <Input
        label="Catatan"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Opsional"
      />
      <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-3">
        <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
          Batal
        </Button>
        <Button type="submit" loading={saving} disabled={!partnerId || !productId}>
          Catat Transit Retur
        </Button>
      </div>
    </form>
  );
}

export function ReturnsManager({ initialReturns, partners, products }: ReturnsManagerProps) {
  const [rows, setRows] = React.useState<ReturnListItem[]>(initialReturns);
  const [partnerFilter, setPartnerFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | ReturnStatus>('ALL');
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const [reportOpen, setReportOpen] = React.useState(false);
  const [receiveTarget, setReceiveTarget] = React.useState<ReturnListItem | null>(null);
  const [receiveNotes, setReceiveNotes] = React.useState('');
  const [cancelTarget, setCancelTarget] = React.useState<ReturnListItem | null>(null);
  const [cancelReason, setCancelReason] = React.useState('');
  const [processing, setProcessing] = React.useState(false);

  const filtered = React.useMemo(() => {
    return rows.filter((row) => {
      if (partnerFilter !== 'ALL' && row.partnerId !== partnerFilter) return false;
      if (statusFilter !== 'ALL' && row.status !== statusFilter) return false;
      return true;
    });
  }, [rows, partnerFilter, statusFilter]);

  async function refreshList() {
    const res = await fetch('/api/returns');
    if (res.ok) {
      const data = await res.json();
      setRows(data.returns);
    }
  }

  async function handleReceive() {
    if (!receiveTarget) return;
    setProcessing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/returns/${receiveTarget.id}/receive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: receiveNotes }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({ tone: 'danger', message: data?.error?.message || 'Gagal menerima retur.' });
        return;
      }
      await refreshList();
      setReceiveTarget(null);
      setReceiveNotes('');
      setFeedback({
        tone: 'success',
        message: 'Retur fisik telah diterima produsen dan dipindahkan dari Transit Retur ke PRODUCER.',
      });
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat menerima retur.' });
    } finally {
      setProcessing(false);
    }
  }

  async function handleCancel() {
    if (!cancelTarget) return;
    setProcessing(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/returns/${cancelTarget.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data?.error?.message || 'Gagal membatalkan retur.',
        });
        return;
      }
      await refreshList();
      setCancelTarget(null);
      setCancelReason('');
      setFeedback({ tone: 'success', message: 'Retur transit berhasil dibatalkan.' });
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat membatalkan retur.' });
    } finally {
      setProcessing(false);
    }
  }

  const columns: TableColumn<ReturnListItem>[] = [
    {
      key: 'reported',
      header: 'Dilaporkan',
      render: (row) => (
        <div>
          <p className="text-xs text-[#0F172A]">{formatBusinessDateTime(row.reportedAt)}</p>
          {row.reconciliationId && (
            <Link
              href={`/reconciliations/${row.reconciliationId}`}
              className="text-xs font-medium text-[#0D9488] hover:underline"
            >
              {row.reconciliationReference ?? 'Lihat Rekonsiliasi'}
            </Link>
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
      key: 'product',
      header: 'Produk & Kondisi',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">{row.productName}</p>
          <p className="text-xs text-[#475569]">Kondisi: {row.condition}</p>
        </div>
      ),
    },
    {
      key: 'qty',
      header: 'Jumlah',
      align: 'right',
      render: (row) => `${formatQuantity(row.quantity)} ${row.productUnit}`,
    },
    {
      key: 'status',
      header: 'Status Retur',
      render: (row) => {
        const cfg = statusConfig[row.status];
        return (
          <div className="space-y-0.5">
            <Badge tone={cfg.tone}>{cfg.label}</Badge>
            {row.receivedAt && (
              <p className="text-[11px] text-[#475569]">
                Diterima {formatBusinessDateTime(row.receivedAt)}
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) =>
        row.status === 'IN_TRANSIT' ? (
          <div className="flex justify-end gap-1.5">
            <Button
              size="sm"
              onClick={() => {
                setReceiveNotes('');
                setReceiveTarget(row);
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Terima Fisik</span>
            </Button>
            {!row.reconciliationItemId && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCancelReason('');
                  setCancelTarget(row);
                }}
                aria-label="Batalkan retur transit"
              >
                <XCircle className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
              </Button>
            )}
          </div>
        ) : (
          <span className="text-xs text-[#94A3B8]">Selesai</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Manajemen Retur</h1>
        </div>
        <Button onClick={() => setReportOpen(true)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Laporkan Retur</span>
        </Button>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-2 md:max-w-lg">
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
            label="Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ReturnStatus)}
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'IN_TRANSIT', label: 'Transit Retur' },
              { value: 'RECEIVED', label: 'Diterima Produsen' },
              { value: 'CANCELLED', label: 'Dibatalkan' },
            ]}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={RotateCcw}
            title="Belum ada catatan retur"
            description="Retur tercatat otomatis saat rekonsiliasi memiliki kuantitas retur atau saat dilaporkan langsung dari toko mitra."
          />
        ) : (
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(r) => r.id}
            mobileSummary={(r) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#0F172A]">
                      {r.productName} ({formatQuantity(r.quantity)} {r.productUnit})
                    </p>
                    <p className="text-xs text-[#475569]">
                      {r.partnerName} · {r.condition}
                    </p>
                  </div>
                  <Badge tone={statusConfig[r.status].tone}>{statusConfig[r.status].label}</Badge>
                </div>
                {r.status === 'IN_TRANSIT' && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setReceiveNotes('');
                      setReceiveTarget(r);
                    }}
                  >
                    Terima Fisik Produsen
                  </Button>
                )}
              </div>
            )}
          />
        )}
      </Card>

      <Dialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Laporkan Barang Retur"
        description="Barang retur yang dilaporkan masuk ke lokasi Transit Retur (belum menambah stok produsen sebelum diterima fisik)."
      >
        {reportOpen && (
          <StandaloneReturnForm
            partners={partners}
            products={products}
            onClose={() => setReportOpen(false)}
            onCreated={refreshList}
          />
        )}
      </Dialog>

      <Dialog
        open={Boolean(receiveTarget)}
        onClose={() => setReceiveTarget(null)}
        title="Konfirmasi Penerimaan Retur Fisik"
        description="Setelah diterima, barang berpindah dari Transit Retur ke lokasi Produsen pada riwayat mutasi stok."
        footer={
          <>
            <Button variant="secondary" onClick={() => setReceiveTarget(null)} disabled={processing}>
              Batal
            </Button>
            <Button loading={processing} onClick={handleReceive}>
              Terima Retur Sekarang
            </Button>
          </>
        }
      >
        {receiveTarget && (
          <div className="space-y-3">
            <p className="text-sm text-[#475569]">
              Produk <strong>{receiveTarget.productName}</strong> sebanyak{' '}
              <strong>
                {formatQuantity(receiveTarget.quantity)} {receiveTarget.productUnit}
              </strong>{' '}
              dari <strong>{receiveTarget.partnerName}</strong> ({receiveTarget.condition}).
            </p>
            <Input
              label="Catatan Penerimaan"
              value={receiveNotes}
              onChange={(e) => setReceiveNotes(e.target.value)}
              placeholder="Opsional, mis. diterima lengkap di gudang"
            />
          </div>
        )}
      </Dialog>

      <Dialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Batalkan Retur Transit"
        description="Stok dikembalikan dari Transit Retur ke Toko Mitra dengan catatan audit."
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelTarget(null)} disabled={processing}>
              Kembali
            </Button>
            <Button
              variant="destructive"
              loading={processing}
              disabled={cancelReason.trim().length < 3}
              onClick={handleCancel}
            >
              Batalkan Retur
            </Button>
          </>
        }
      >
        <Input
          label="Alasan Pembatalan"
          required
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Minimal 3 karakter"
        />
      </Dialog>
    </div>
  );
}
