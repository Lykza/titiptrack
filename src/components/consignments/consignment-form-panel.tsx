'use client';

import * as React from 'react';
import Link from 'next/link';
import { CheckCircle2, Plus, Save, Trash2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatBps, formatIdr, formatQuantity } from '@/lib/money';
import type {
  ConsignmentDetailView,
  ConsignmentTermsPreview,
} from '@/modules/consignments/application/consignment-service';
import { computeConsignmentLineSummary } from '@/modules/consignments/domain/snapshot';

export interface ConsignmentPartnerOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface LineDraft {
  key: string;
  productId: string;
  quantity: string;
  lineNotes: string;
}

interface ConsignmentFormPanelProps {
  partners: ConsignmentPartnerOption[];
  initialDraft?: ConsignmentDetailView | null;
  onCancel: () => void;
  onSaved: (detail: ConsignmentDetailView) => void | Promise<void>;
}

function todayWitaIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function ConsignmentFormPanel({
  partners,
  initialDraft,
  onCancel,
  onSaved,
}: ConsignmentFormPanelProps) {
  const activePartners = React.useMemo(
    () => partners.filter((p) => p.isActive || p.id === initialDraft?.consignment.partnerId),
    [partners, initialDraft]
  );

  const [partnerId, setPartnerId] = React.useState(
    initialDraft?.consignment.partnerId || activePartners[0]?.id || ''
  );
  const [consignmentDate, setConsignmentDate] = React.useState(
    initialDraft?.consignment.consignmentDate || todayWitaIso()
  );
  const [notes, setNotes] = React.useState(initialDraft?.consignment.notes || '');
  const [lines, setLines] = React.useState<LineDraft[]>(() => {
    if (initialDraft && initialDraft.items.length > 0) {
      return initialDraft.items.map((item) => ({
        key: item.id,
        productId: item.productId,
        quantity: String(item.quantity),
        lineNotes: item.lineNotes,
      }));
    }
    return [{ key: 'line-1', productId: '', quantity: '1', lineNotes: '' }];
  });

  const [preview, setPreview] = React.useState<ConsignmentTermsPreview | null>(null);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [previewError, setPreviewError] = React.useState<{ key: string; message: string } | null>(
    null
  );

  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [savingMode, setSavingMode] = React.useState<'DRAFT' | 'CONFIRM' | null>(null);
  const [confirmDialogOpen, setConfirmDialogOpen] = React.useState(false);

  const isTargetValid = Boolean(partnerId) && /^\d{4}-\d{2}-\d{2}$/.test(consignmentDate);
  const targetKey = isTargetValid ? `${partnerId}:${consignmentDate}` : null;

  React.useEffect(() => {
    if (!targetKey) {
      return;
    }

    let cancelled = false;

    fetch(
      `/api/consignments/preview-terms?partnerId=${encodeURIComponent(partnerId)}&date=${encodeURIComponent(consignmentDate)}`
    )
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error?.message || 'Gagal memuat ketentuan produk mitra.');
        }
        return data as ConsignmentTermsPreview;
      })
      .then((data) => {
        if (cancelled) return;
        setPreview(data);
        setPreviewError(null);
        setLoadedKey(targetKey);
        setLines((prev) =>
          prev.map((line) => {
            if (line.productId && data.productTerms.some((p) => p.productId === line.productId)) {
              return line;
            }
            if (!line.productId && data.productTerms.length > 0 && prev.length === 1) {
              return { ...line, productId: data.productTerms[0].productId };
            }
            return line;
          })
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setPreviewError({
            key: targetKey,
            message: err instanceof Error ? err.message : 'Gagal memuat ketentuan.',
          });
          setLoadedKey(targetKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [partnerId, consignmentDate, targetKey]);

  const activePreview = targetKey && loadedKey === targetKey && !previewError ? preview : null;
  const activePreviewError = targetKey && previewError?.key === targetKey ? previewError.message : null;
  const previewLoading = Boolean(targetKey && loadedKey !== targetKey);

  const termsByProduct = React.useMemo(() => {
    const map = new Map<string, ConsignmentTermsPreview['productTerms'][number]>();
    for (const item of activePreview?.productTerms ?? []) {
      map.set(item.productId, item);
    }
    return map;
  }, [activePreview]);

  const summary = React.useMemo(() => {
    let totalQuantity = 0;
    let estimatedGross = 0;
    let estimatedCommission = 0;
    let estimatedNet = 0;

    for (const line of lines) {
      const term = termsByProduct.get(line.productId);
      const qty = Number(line.quantity);
      if (!term || !Number.isSafeInteger(qty) || qty <= 0) continue;

      const calc = computeConsignmentLineSummary({
        quantity: qty,
        sellingPriceSnapshot: term.sellingPrice,
        commissionBpsSnapshot: term.commissionBps,
      });
      totalQuantity += qty;
      estimatedGross += calc.grossValue;
      estimatedCommission += calc.estimatedCommission;
      estimatedNet += calc.estimatedNetValue;
    }

    return { totalQuantity, estimatedGross, estimatedCommission, estimatedNet };
  }, [lines, termsByProduct]);

  function addLine() {
    const usedIds = new Set(lines.map((l) => l.productId));
    const nextProduct =
      activePreview?.productTerms.find((p) => !usedIds.has(p.productId))?.productId || '';
    setLines((prev) => [
      ...prev,
      {
        key: `line-${Date.now()}-${prev.length + 1}`,
        productId: nextProduct,
        quantity: '1',
        lineNotes: '',
      },
    ]);
  }

  function removeLine(key: string) {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  }

  function updateLine(key: string, patch: Partial<Omit<LineDraft, 'key'>>) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  }

  function validateBeforeSubmit(): boolean {
    setFormError(null);
    setFieldErrors({});

    if (!partnerId) {
      setFormError('Pilih toko mitra terlebih dahulu.');
      return false;
    }
    if (activePreview?.agreementError) {
      setFormError(activePreview.agreementError);
      return false;
    }
    const seen = new Set<string>();
    for (const line of lines) {
      if (!line.productId) {
        setFormError('Setiap baris harus memilih produk.');
        return false;
      }
      if (seen.has(line.productId)) {
        setFormError('Produk yang sama tidak boleh muncul lebih dari satu baris.');
        return false;
      }
      seen.add(line.productId);
      const qty = Number(line.quantity);
      if (!Number.isSafeInteger(qty) || qty < 1) {
        setFormError('Kuantitas setiap produk harus bilangan bulat minimal 1.');
        return false;
      }
    }
    return true;
  }

  async function submitConsignment(confirmImmediately: boolean) {
    if (!validateBeforeSubmit()) {
      setConfirmDialogOpen(false);
      return;
    }

    setSavingMode(confirmImmediately ? 'CONFIRM' : 'DRAFT');
    try {
      const payload = {
        partnerId,
        consignmentDate,
        notes,
        items: lines.map((l) => ({
          productId: l.productId,
          quantity: Number(l.quantity),
          lineNotes: l.lineNotes,
        })),
      };

      let detail: ConsignmentDetailView;

      if (initialDraft) {
        const patchRes = await fetch(`/api/consignments/${initialDraft.consignment.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const patchData = await patchRes.json().catch(() => null);
        if (!patchRes.ok) {
          setFormError(patchData?.error?.message || 'Gagal memperbarui draft penitipan.');
          setFieldErrors(patchData?.error?.fieldErrors || {});
          setConfirmDialogOpen(false);
          return;
        }
        detail = patchData as ConsignmentDetailView;

        if (confirmImmediately) {
          const confirmRes = await fetch(
            `/api/consignments/${initialDraft.consignment.id}/confirm`,
            { method: 'POST' }
          );
          const confirmData = await confirmRes.json().catch(() => null);
          if (!confirmRes.ok) {
            setFormError(confirmData?.error?.message || 'Gagal mengonfirmasi penitipan.');
            setConfirmDialogOpen(false);
            return;
          }
          detail = confirmData as ConsignmentDetailView;
        }
      } else {
        const res = await fetch('/api/consignments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, confirmImmediately }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setFormError(data?.error?.message || 'Gagal menyimpan penitipan.');
          setFieldErrors(data?.error?.fieldErrors || {});
          setConfirmDialogOpen(false);
          return;
        }
        detail = data as ConsignmentDetailView;
      }

      setConfirmDialogOpen(false);
      await onSaved(detail);
    } catch {
      setFormError('Koneksi gagal saat menyimpan penitipan.');
      setConfirmDialogOpen(false);
    } finally {
      setSavingMode(null);
    }
  }

  const productOptions = [
    { value: '', label: 'Pilih produk...' },
    ...(activePreview?.productTerms.map((p) => ({
      value: p.productId,
      label: `${p.productName} (${formatIdr(p.sellingPrice)} · ${formatBps(p.commissionBps)})`,
    })) ?? []),
  ];

  const canSubmit =
    Boolean(partnerId) &&
    !previewLoading &&
    !activePreview?.agreementError &&
    (activePreview?.productTerms.length ?? 0) > 0;

  return (
    <Card
      title={initialDraft ? 'Ubah Draft Penitipan' : 'Catat Penitipan Barang Baru'}
      description="Pilih toko mitra, tanggal, dan produk. Sistem mengambil snapshot harga, komisi, dan kesepakatan aktif saat konfirmasi."
    >
      <div className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}
        {activePreviewError && <Alert tone="danger">{activePreviewError}</Alert>}

        <div className="grid gap-4 md:grid-cols-3">
          <Select
            label="Toko Mitra"
            required
            value={partnerId}
            onChange={(e) => setPartnerId(e.target.value)}
            options={
              activePartners.length > 0
                ? activePartners.map((p) => ({ value: p.id, label: p.name }))
                : [{ value: '', label: 'Belum ada toko mitra aktif' }]
            }
            error={fieldErrors.partnerId?.[0]}
          />
          <Input
            label="Tanggal Penitipan"
            type="date"
            required
            value={consignmentDate}
            onChange={(e) => setConsignmentDate(e.target.value)}
            error={fieldErrors.consignmentDate?.[0]}
          />
          <Input
            label="Catatan Penitipan"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Opsional, mis. pengiriman pagi"
            error={fieldErrors.notes?.[0]}
          />
        </div>

        {activePreview?.agreementError && (
          <Alert tone="warning" title="Kesepakatan Belum Siap">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>{activePreview.agreementError}</span>
              <Link href="/agreements" className="font-semibold underline">
                Atur Kesepakatan
              </Link>
            </div>
          </Alert>
        )}

        {activePreview?.agreement && !activePreview.agreementError && (
          <div className="rounded-md border border-[#99F6E4] bg-[#E6F7F4] px-4 py-3 text-xs text-[#1E3A8A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">
                Snapshot Kesepakatan Aktif: Versi v{activePreview.agreement.versionNumber}
              </span>
              <Badge tone="primary" showIcon={false}>
                {activePreview.agreement.paymentMode === 'PER_RECONCILIATION'
                  ? 'Bayar Per Rekonsiliasi'
                  : 'Bayar Gabungan'}
              </Badge>
            </div>
            <p className="mt-1 text-[#0F766E]">
              Rusak:{' '}
              {activePreview.agreement.damageResponsibility === 'PARTNER'
                ? `Ditanggung Mitra (${formatIdr(activePreview.agreement.damageChargeValue ?? 0)}/unit)`
                : 'Ditanggung Produsen'}{' '}
              · Hilang:{' '}
              {activePreview.agreement.lossResponsibility === 'PARTNER'
                ? `Ditanggung Mitra (${formatIdr(activePreview.agreement.lossChargeValue ?? 0)}/unit)`
                : 'Ditanggung Produsen'}
            </p>
          </div>
        )}

        {activePreview && !activePreview.agreementError && activePreview.productTerms.length === 0 && (
          <Alert tone="warning">
            Belum ada produk aktif. Tambahkan atau aktifkan produk terlebih dahulu di menu{' '}
            <Link href="/products" className="font-semibold underline">
              Produk
            </Link>
            .
          </Alert>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F172A]">Daftar Produk Dititipkan</h3>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={addLine}
              disabled={!canSubmit || lines.length >= (activePreview?.productTerms.length ?? 0)}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah Baris</span>
            </Button>
          </div>

          <div className="space-y-3">
            {lines.map((line, idx) => {
              const term = termsByProduct.get(line.productId);
              const qtyNum = Number(line.quantity);
              const lineCalc =
                term && Number.isSafeInteger(qtyNum) && qtyNum > 0
                  ? computeConsignmentLineSummary({
                      quantity: qtyNum,
                      sellingPriceSnapshot: term.sellingPrice,
                      commissionBpsSnapshot: term.commissionBps,
                    })
                  : null;

              return (
                <div
                  key={line.key}
                  className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                >
                  <div className="grid gap-3 md:grid-cols-12 md:items-start">
                    <div className="md:col-span-5">
                      <Select
                        label={`Produk #${idx + 1}`}
                        required
                        value={line.productId}
                        onChange={(e) => updateLine(line.key, { productId: e.target.value })}
                        options={productOptions}
                      />
                    </div>
                    <div className="md:col-span-2">
                      <Input
                        label={term ? `Jumlah (${term.productUnit})` : 'Jumlah'}
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={line.quantity}
                        onChange={(e) => updateLine(line.key, { quantity: e.target.value })}
                      />
                    </div>
                    <div className="md:col-span-4">
                      <Input
                        label="Catatan Baris"
                        value={line.lineNotes}
                        onChange={(e) => updateLine(line.key, { lineNotes: e.target.value })}
                        placeholder="Opsional"
                      />
                    </div>
                    <div className="flex justify-end md:col-span-1 md:pt-7">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeLine(line.key)}
                        disabled={lines.length === 1}
                        aria-label={`Hapus baris ${idx + 1}`}
                      >
                        <Trash2 className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  {term && (
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2 text-xs text-[#475569]">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>Harga: {formatIdr(term.sellingPrice)}</span>
                        <span>·</span>
                        <span>Komisi: {formatBps(term.commissionBps)}</span>
                        {term.hasPartnerOverride && (
                          <Badge tone="info" showIcon={false}>
                            Ketentuan Khusus Mitra
                          </Badge>
                        )}
                      </div>
                      {lineCalc && (
                        <div className="font-medium text-[#0F172A] tabular-nums">
                          Est. Bruto: {formatIdr(lineCalc.grossValue)} · Est. Bersih:{' '}
                          {formatIdr(lineCalc.estimatedNetValue)}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[#475569]">Total Kuantitas</p>
              <p className="text-base font-semibold text-[#0F172A] tabular-nums">
                {formatQuantity(summary.totalQuantity)} unit
              </p>
            </div>
            <div>
              <p className="text-xs text-[#475569]">Est. Nilai Jual (Jika Habis)</p>
              <p className="text-base font-semibold text-[#0F172A] tabular-nums">
                {formatIdr(summary.estimatedGross)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#475569]">Est. Komisi Mitra</p>
              <p className="text-base font-semibold text-[#475569] tabular-nums">
                {formatIdr(summary.estimatedCommission)}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#475569]">Est. Bersih Produsen</p>
              <p className="text-base font-semibold text-[#16A34A] tabular-nums">
                {formatIdr(summary.estimatedNet)}
              </p>
            </div>
          </div>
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
            onClick={() => submitConsignment(false)}
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>Simpan Draft</span>
          </Button>
          <Button
            type="button"
            disabled={!canSubmit || savingMode !== null}
            onClick={() => {
              if (validateBeforeSubmit()) {
                setConfirmDialogOpen(true);
              }
            }}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Tinjau &amp; Konfirmasi</span>
          </Button>
        </div>
      </div>

      <Dialog
        open={confirmDialogOpen}
        onClose={() => setConfirmDialogOpen(false)}
        title="Konfirmasi Penitipan Barang"
        description="Periksa ringkasan sebelum mengunci snapshot transaksi dan menambah stok toko mitra."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmDialogOpen(false)}
              disabled={savingMode === 'CONFIRM'}
            >
              Kembali
            </Button>
            <Button
              loading={savingMode === 'CONFIRM'}
              onClick={() => submitConsignment(true)}
            >
              Konfirmasi Sekarang
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-[#475569]">Toko Mitra</span>
              <span className="font-medium text-[#0F172A]">{activePreview?.partnerName}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#475569]">Tanggal</span>
              <span className="font-medium text-[#0F172A]">{consignmentDate}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#475569]">Total Unit</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatQuantity(summary.totalQuantity)} unit ({lines.length} produk)
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#475569]">Est. Nilai Bruto</span>
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {formatIdr(summary.estimatedGross)}
              </span>
            </div>
          </div>
          <p className="text-xs text-[#475569]">
            Setelah dikonfirmasi, nomor referensi <strong>TTP</strong> diterbitkan, stok di lokasi
            mitra bertambah pada riwayat mutasi stok, dan transaksi tidak dapat diedit langsung (koreksi
            hanya melalui pembalikan).
          </p>
        </div>
      </Dialog>
    </Card>
  );
}
