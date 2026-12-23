'use client';

import * as React from 'react';
import { CheckCircle2, FileText, Plus, Save, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatBusinessDate } from '@/lib/date';
import { formatIdr, formatQuantity } from '@/lib/money';
import type {
  BillableReconciliationsResult,
  BillingMode,
  InvoiceDetailView,
} from '@/modules/finance/application/invoice-service';

export interface FinancePartnerOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface AdjustmentDraft {
  key: string;
  description: string;
  amount: string;
}

interface InvoiceFormPanelProps {
  partners: FinancePartnerOption[];
  onCancel: () => void;
  onSaved: (detail: InvoiceDetailView) => void | Promise<void>;
}

function todayWitaIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function InvoiceFormPanel({ partners, onCancel, onSaved }: InvoiceFormPanelProps) {
  const activePartners = React.useMemo(() => partners.filter((p) => p.isActive), [partners]);
  const [partnerId, setPartnerId] = React.useState(activePartners[0]?.id || '');
  const [billingMode, setBillingMode] = React.useState<BillingMode>('PER_RECONCILIATION');
  const [selectedRecIds, setSelectedRecIds] = React.useState<string[]>([]);
  const [issueDate, setIssueDate] = React.useState(() => todayWitaIso());
  const [dueDate, setDueDate] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [adjustments, setAdjustments] = React.useState<AdjustmentDraft[]>([]);

  const [billable, setBillable] = React.useState<BillableReconciliationsResult | null>(null);
  const [loadedPartnerId, setLoadedPartnerId] = React.useState<string | null>(null);
  const [loadError, setLoadError] = React.useState<{ partnerId: string; message: string } | null>(
    null
  );

  const [formError, setFormError] = React.useState<string | null>(null);
  const [savingMode, setSavingMode] = React.useState<'DRAFT' | 'ISSUE' | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  React.useEffect(() => {
    if (!partnerId) return;
    let cancelled = false;

    fetch(`/api/invoices/billable?partnerId=${encodeURIComponent(partnerId)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error?.message || 'Gagal memuat rekonsiliasi siap tagih.');
        }
        return data as BillableReconciliationsResult;
      })
      .then((data) => {
        if (cancelled) return;
        setBillable(data);
        setLoadError(null);
        setLoadedPartnerId(partnerId);
        setBillingMode(data.preferredPaymentMode);
        setSelectedRecIds(
          data.reconciliations.length > 0
            ? data.preferredPaymentMode === 'COMBINED'
              ? data.reconciliations.map((r) => r.id)
              : [data.reconciliations[0].id]
            : []
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError({
            partnerId,
            message: err instanceof Error ? err.message : 'Gagal memuat data tagihan.',
          });
          setLoadedPartnerId(partnerId);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [partnerId]);

  const activeBillable =
    partnerId && loadedPartnerId === partnerId && !loadError ? billable : null;
  const activeLoadError =
    partnerId && loadError?.partnerId === partnerId ? loadError.message : null;
  const loadingBillable = Boolean(partnerId && loadedPartnerId !== partnerId);

  function toggleRecSelection(id: string) {
    if (billingMode === 'PER_RECONCILIATION') {
      setSelectedRecIds([id]);
      return;
    }
    setSelectedRecIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function handleBillingModeChange(mode: BillingMode) {
    setBillingMode(mode);
    if (mode === 'PER_RECONCILIATION' && selectedRecIds.length > 1) {
      setSelectedRecIds([selectedRecIds[0]]);
    }
  }

  function addAdjustment() {
    setAdjustments((prev) => [
      ...prev,
      { key: `adj-${Date.now()}-${prev.length + 1}`, description: '', amount: '' },
    ]);
  }

  const selectedReconciliations = React.useMemo(() => {
    const idSet = new Set(selectedRecIds);
    return (activeBillable?.reconciliations ?? []).filter((r) => idSet.has(r.id));
  }, [activeBillable, selectedRecIds]);

  const summary = React.useMemo(() => {
    let grossSales = 0;
    let commission = 0;
    let netSales = 0;
    let charges = 0;
    for (const r of selectedReconciliations) {
      grossSales += r.grossSales;
      commission += r.commissionTotal;
      netSales += r.netSales;
      charges += r.additionalCharges;
    }
    let adjTotal = 0;
    for (const adj of adjustments) {
      const val = Number(adj.amount);
      if (Number.isSafeInteger(val)) adjTotal += val;
    }
    const total = netSales + charges + adjTotal;
    return { grossSales, commission, netSales, charges, adjTotal, total };
  }, [selectedReconciliations, adjustments]);

  const canSubmit =
    Boolean(partnerId) &&
    !loadingBillable &&
    selectedReconciliations.length > 0 &&
    summary.total >= 0 &&
    (!dueDate || dueDate >= issueDate);

  async function submitInvoice(issueImmediately: boolean) {
    setFormError(null);
    for (const adj of adjustments) {
      if (adj.description.trim().length < 2) {
        setFormError('Deskripsi setiap penyesuaian minimal 2 karakter.');
        setConfirmOpen(false);
        return;
      }
      const amt = Number(adj.amount);
      if (!Number.isSafeInteger(amt) || amt === 0) {
        setFormError('Nominal penyesuaian harus bilangan bulat dan bukan 0.');
        setConfirmOpen(false);
        return;
      }
    }

    setSavingMode(issueImmediately ? 'ISSUE' : 'DRAFT');
    try {
      const res = await fetch('/api/invoices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId,
          billingMode,
          reconciliationIds: selectedRecIds,
          issueDate,
          dueDate: dueDate || null,
          notes,
          adjustments: adjustments.map((a) => ({
            description: a.description.trim(),
            amount: Number(a.amount),
          })),
          issueImmediately,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFormError(data?.error?.message || 'Gagal membuat tagihan.');
        setConfirmOpen(false);
        return;
      }
      setConfirmOpen(false);
      await onSaved(data as InvoiceDetailView);
    } catch {
      setFormError('Koneksi gagal saat membuat tagihan.');
      setConfirmOpen(false);
    } finally {
      setSavingMode(null);
    }
  }

  return (
    <Card
      title="Buat Tagihan Baru"
      description="Pilih satu rekonsiliasi final (per rekonsiliasi) atau gabungkan beberapa rekonsiliasi yang belum ditagihkan."
    >
      <div className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}
        {activeLoadError && <Alert tone="danger">{activeLoadError}</Alert>}

        <div className="grid gap-4 md:grid-cols-4">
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
          <Select
            label="Mode Penagihan"
            required
            value={billingMode}
            onChange={(e) => handleBillingModeChange(e.target.value as BillingMode)}
            options={[
              { value: 'PER_RECONCILIATION', label: 'Per Rekonsiliasi' },
              { value: 'COMBINED', label: 'Gabungan Beberapa Rekonsiliasi' },
            ]}
            helperText={
              activeBillable
                ? `Kesepakatan mitra: ${activeBillable.preferredPaymentMode === 'COMBINED' ? 'Gabungan' : 'Per Rekonsiliasi'}`
                : undefined
            }
          />
          <Input
            label="Tanggal Tagihan"
            type="date"
            required
            value={issueDate}
            onChange={(e) => setIssueDate(e.target.value)}
          />
          <Input
            label="Jatuh Tempo"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            error={dueDate && dueDate < issueDate ? 'Tidak boleh sebelum tanggal tagihan' : undefined}
          />
        </div>

        <Input
          label="Catatan Tagihan"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Opsional, mis. rekening transfer tujuan"
        />

        {loadingBillable && (
          <p className="text-sm text-[#475569]">Memuat rekonsiliasi final yang belum ditagihkan...</p>
        )}

        {activeBillable && activeBillable.reconciliations.length === 0 && (
          <Alert tone="warning" title="Tidak Ada Rekonsiliasi Siap Tagih">
            Seluruh rekonsiliasi final untuk mitra ini sudah ditagihkan atau belum ada rekonsiliasi
            berstatus Final.
          </Alert>
        )}

        {activeBillable && activeBillable.reconciliations.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-sm font-semibold text-[#0F172A]">
              Pilih Rekonsiliasi Final ({activeBillable.reconciliations.length} tersedia)
            </p>
            <div className="divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0] bg-[#F8FAFC]">
              {activeBillable.reconciliations.map((rec) => {
                const checked = selectedRecIds.includes(rec.id);
                return (
                  <label
                    key={rec.id}
                    className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-white"
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type={billingMode === 'PER_RECONCILIATION' ? 'radio' : 'checkbox'}
                        name="billable-reconciliation"
                        checked={checked}
                        onChange={() => toggleRecSelection(rec.id)}
                        className="h-4 w-4 border-[#E2E8F0] text-[#0D9488] focus:ring-[#0D9488]"
                      />
                      <div>
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {rec.referenceNumber ?? rec.id}
                        </p>
                        <p className="text-xs text-[#475569]">
                          Periode {formatBusinessDate(rec.periodStart)} –{' '}
                          {formatBusinessDate(rec.periodEnd)} · Terjual{' '}
                          {formatQuantity(rec.totalSoldQuantity)} unit
                        </p>
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-sm font-semibold text-[#0F172A]">
                        {formatIdr(rec.totalObligation)}
                      </p>
                      <p className="text-xs text-[#475569]">
                        Bersih {formatIdr(rec.netSales)} · Tanggungan{' '}
                        {formatIdr(rec.additionalCharges)}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-[#0F172A]">Penyesuaian Tambahan (Opsional)</p>
            <Button type="button" variant="secondary" size="sm" onClick={addAdjustment}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah Penyesuaian</span>
            </Button>
          </div>
          {adjustments.map((adj, idx) => (
            <div key={adj.key} className="grid gap-3 sm:grid-cols-12 sm:items-end">
              <div className="sm:col-span-7">
                <Input
                  label={`Deskripsi #${idx + 1}`}
                  required
                  value={adj.description}
                  onChange={(e) =>
                    setAdjustments((prev) =>
                      prev.map((a) =>
                        a.key === adj.key ? { ...a, description: e.target.value } : a
                      )
                    )
                  }
                  placeholder="Mis. Potongan promosi / biaya kirim"
                />
              </div>
              <div className="sm:col-span-4">
                <Input
                  label="Nominal (+ / - Rp)"
                  type="number"
                  step={1}
                  required
                  value={adj.amount}
                  onChange={(e) =>
                    setAdjustments((prev) =>
                      prev.map((a) => (a.key === adj.key ? { ...a, amount: e.target.value } : a))
                    )
                  }
                  placeholder="-10000 atau 15000"
                />
              </div>
              <div className="sm:col-span-1 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setAdjustments((prev) => prev.filter((a) => a.key !== adj.key))}
                  aria-label="Hapus penyesuaian"
                >
                  <Trash2 className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-5">
            <div>
              <p className="text-xs text-[#475569]">Penjualan Kotor</p>
              <p className="text-sm font-semibold text-[#0F172A] tabular-nums">
                {formatIdr(summary.grossSales)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#475569]">Komisi Mitra</p>
              <p className="text-sm font-semibold text-[#475569] tabular-nums">
                − {formatIdr(summary.commission)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#475569]">Tanggungan Rusak/Hilang</p>
              <p className="text-sm font-semibold text-[#D97706] tabular-nums">
                + {formatIdr(summary.charges)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#475569]">Penyesuaian</p>
              <p className="text-sm font-semibold text-[#0F172A] tabular-nums">
                {formatIdr(summary.adjTotal)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#475569]">Total Tagihan</p>
              <p className="text-base font-semibold text-[#16A34A] tabular-nums">
                {formatIdr(summary.total)}
              </p>
            </div>
          </div>
          {summary.total < 0 && (
            <p className="mt-2 text-xs font-medium text-[#DC2626]">
              Total tagihan tidak boleh bernilai negatif.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={savingMode !== null}>
            Batal
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!canSubmit || savingMode !== null}
            loading={savingMode === 'DRAFT'}
            onClick={() => submitInvoice(false)}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>Simpan Draft</span>
          </Button>
          <Button
            type="button"
            disabled={!canSubmit || savingMode !== null}
            onClick={() => setConfirmOpen(true)}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Tinjau &amp; Terbitkan</span>
          </Button>
        </div>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Terbitkan Tagihan"
        description="Nomor tagihan INV akan diterbitkan dan rekonsiliasi terkait dikunci dari penagihan ganda."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmOpen(false)}
              disabled={savingMode === 'ISSUE'}
            >
              Kembali
            </Button>
            <Button loading={savingMode === 'ISSUE'} onClick={() => submitInvoice(true)}>
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>Terbitkan Tagihan</span>
            </Button>
          </>
        }
      >
        <div className="space-y-2 text-sm tabular-nums">
          <div className="flex justify-between">
            <span className="text-[#475569]">Toko Mitra</span>
            <span className="font-medium text-[#0F172A]">{activeBillable?.partnerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#475569]">Mode</span>
            <Badge tone="primary" showIcon={false}>
              {billingMode === 'COMBINED' ? 'Gabungan' : 'Per Rekonsiliasi'}
            </Badge>
          </div>
          <div className="flex justify-between">
            <span className="text-[#475569]">Rekonsiliasi</span>
            <span className="font-medium text-[#0F172A]">{selectedReconciliations.length} item</span>
          </div>
          <div className="flex justify-between border-t border-[#E2E8F0] pt-2">
            <span className="font-semibold text-[#0F172A]">Total Tagihan</span>
            <span className="font-semibold text-[#16A34A]">{formatIdr(summary.total)}</span>
          </div>
        </div>
      </Dialog>
    </Card>
  );
}
