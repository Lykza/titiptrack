'use client';

import * as React from 'react';
import { CheckCircle2, ClipboardCheck, Save } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatBps, formatIdr, formatQuantity } from '@/lib/money';
import type {
  PreparedReconciliationItem,
  ReconciliationDetailView,
  ReconciliationPrepareResult,
} from '@/modules/reconciliations/application/reconciliation-service';
import { calculateReconciliationLine } from '@/modules/reconciliations/domain/calculator';

export interface ReconciliationPartnerOption {
  id: string;
  name: string;
  isActive: boolean;
}

interface LineInputState {
  physicalRemaining: string;
  returnedQuantity: string;
  damagedQuantity: string;
  lostQuantity: string;
  returnCondition: string;
  lineNotes: string;
}

interface ReconciliationFormPanelProps {
  partners: ReconciliationPartnerOption[];
  initialDraft?: ReconciliationDetailView | null;
  onCancel: () => void;
  onSaved: (detail: ReconciliationDetailView) => void | Promise<void>;
}

function todayWitaIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function monthStartWitaIso(): string {
  return `${todayWitaIso().slice(0, 7)}-01`;
}

function defaultLineInput(item: PreparedReconciliationItem): LineInputState {
  return {
    physicalRemaining: String(item.availableQuantity),
    returnedQuantity: '0',
    damagedQuantity: '0',
    lostQuantity: '0',
    returnCondition: 'Baik / Layak Jual',
    lineNotes: '',
  };
}

export function ReconciliationFormPanel({
  partners,
  initialDraft,
  onCancel,
  onSaved,
}: ReconciliationFormPanelProps) {
  const activePartners = React.useMemo(
    () => partners.filter((p) => p.isActive || p.id === initialDraft?.reconciliation.partnerId),
    [partners, initialDraft]
  );

  const [partnerId, setPartnerId] = React.useState(
    initialDraft?.reconciliation.partnerId || activePartners[0]?.id || ''
  );
  const [periodStart, setPeriodStart] = React.useState(
    initialDraft?.reconciliation.periodStart || monthStartWitaIso()
  );
  const [periodEnd, setPeriodEnd] = React.useState(
    initialDraft?.reconciliation.periodEnd || todayWitaIso()
  );
  const [notes, setNotes] = React.useState(initialDraft?.reconciliation.notes || '');

  const [prepared, setPrepared] = React.useState<ReconciliationPrepareResult | null>(null);
  const [loadedKey, setLoadedKey] = React.useState<string | null>(null);
  const [prepareError, setPrepareError] = React.useState<{ key: string; message: string } | null>(
    null
  );
  const [lineInputs, setLineInputs] = React.useState<Record<string, LineInputState>>({});

  const [formError, setFormError] = React.useState<string | null>(null);
  const [savingMode, setSavingMode] = React.useState<'DRAFT' | 'FINAL' | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const isTargetValid = Boolean(partnerId) && /^\d{4}-\d{2}-\d{2}$/.test(periodEnd);
  const targetKey = isTargetValid ? `${partnerId}:${periodEnd}` : null;

  React.useEffect(() => {
    if (!targetKey) return;
    let cancelled = false;

    fetch(
      `/api/reconciliations/prepare?partnerId=${encodeURIComponent(partnerId)}&periodEnd=${encodeURIComponent(periodEnd)}`
    )
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(data?.error?.message || 'Gagal memuat stok tersedia mitra.');
        }
        return data as ReconciliationPrepareResult;
      })
      .then((data) => {
        if (cancelled) return;
        setPrepared(data);
        setPrepareError(null);
        setLoadedKey(targetKey);
        setLineInputs((prev) => {
          const next: Record<string, LineInputState> = {};
          for (const item of data.items) {
            const draftMatch =
              initialDraft?.reconciliation.partnerId === partnerId
                ? initialDraft.items.find((d) => d.productId === item.productId)
                : undefined;

            if (prev[item.productId]) {
              next[item.productId] = prev[item.productId];
            } else if (draftMatch) {
              next[item.productId] = {
                physicalRemaining: String(draftMatch.physicalRemaining),
                returnedQuantity: String(draftMatch.returnedQuantity),
                damagedQuantity: String(draftMatch.damagedQuantity),
                lostQuantity: String(draftMatch.lostQuantity),
                returnCondition: draftMatch.returnCondition,
                lineNotes: draftMatch.lineNotes,
              };
            } else {
              next[item.productId] = defaultLineInput(item);
            }
          }
          return next;
        });
      })
      .catch((err) => {
        if (!cancelled) {
          setPrepareError({
            key: targetKey,
            message: err instanceof Error ? err.message : 'Gagal memuat stok mitra.',
          });
          setLoadedKey(targetKey);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [partnerId, periodEnd, targetKey, initialDraft]);

  const activePrepared = targetKey && loadedKey === targetKey && !prepareError ? prepared : null;
  const activePrepareError = targetKey && prepareError?.key === targetKey ? prepareError.message : null;
  const loadingPrepared = Boolean(targetKey && loadedKey !== targetKey);

  function updateField(productId: string, patch: Partial<LineInputState>) {
    setLineInputs((prev) => ({
      ...prev,
      [productId]: {
        ...(prev[productId] ?? {
          physicalRemaining: '0',
          returnedQuantity: '0',
          damagedQuantity: '0',
          lostQuantity: '0',
          returnCondition: 'Baik / Layak Jual',
          lineNotes: '',
        }),
        ...patch,
      },
    }));
  }

  const computedLines = React.useMemo(() => {
    if (!activePrepared) return [];
    return activePrepared.items.map((item) => {
      const inp = lineInputs[item.productId] ?? defaultLineInput(item);
      const physical = Number(inp.physicalRemaining);
      const returned = Number(inp.returnedQuantity);
      const damaged = Number(inp.damagedQuantity);
      const lost = Number(inp.lostQuantity);

      const validInts = [physical, returned, damaged, lost].every(
        (n) => Number.isSafeInteger(n) && n >= 0
      );

      if (!validInts) {
        return { item, inp, calc: null, lineError: 'Kuantitas harus bilangan bulat >= 0.' };
      }

      try {
        const calc = calculateReconciliationLine({
          availableQuantity: item.availableQuantity,
          physicalRemaining: physical,
          returnedQuantity: returned,
          damagedQuantity: damaged,
          lostQuantity: lost,
          sellingPriceSnapshot: item.sellingPriceSnapshot,
          commissionBpsSnapshot: item.commissionBpsSnapshot,
          damageResponsibility: item.damageResponsibility,
          lossResponsibility: item.lossResponsibility,
          damageChargeSnapshot: item.damageChargeSnapshot,
          lossChargeSnapshot: item.lossChargeSnapshot,
        });
        const conditionErr =
          returned > 0 && inp.returnCondition.trim().length < 2
            ? 'Isi kondisi barang retur.'
            : null;
        return { item, inp, calc, lineError: conditionErr };
      } catch (err) {
        return {
          item,
          inp,
          calc: null,
          lineError: err instanceof Error ? err.message : 'Perhitungan tidak valid.',
        };
      }
    });
  }, [activePrepared, lineInputs]);

  const totals = React.useMemo(() => {
    return computedLines.reduce(
      (acc, row) => {
        if (!row.calc) return acc;
        return {
          available: acc.available + row.item.availableQuantity,
          sold: acc.sold + row.calc.soldQuantity,
          returned: acc.returned + Number(row.inp.returnedQuantity),
          damaged: acc.damaged + Number(row.inp.damagedQuantity),
          lost: acc.lost + Number(row.inp.lostQuantity),
          grossSales: acc.grossSales + row.calc.grossSales,
          commission: acc.commission + row.calc.commissionAmount,
          netSales: acc.netSales + row.calc.netSales,
          charges: acc.charges + row.calc.damageChargeTotal + row.calc.lossChargeTotal,
          obligation: acc.obligation + row.calc.totalObligation,
        };
      },
      {
        available: 0,
        sold: 0,
        returned: 0,
        damaged: 0,
        lost: 0,
        grossSales: 0,
        commission: 0,
        netSales: 0,
        charges: 0,
        obligation: 0,
      }
    );
  }, [computedLines]);

  const hasLineError = computedLines.some((r) => Boolean(r.lineError));
  const canSubmit =
    Boolean(activePrepared) &&
    !loadingPrepared &&
    computedLines.length > 0 &&
    !hasLineError &&
    periodEnd >= periodStart;

  async function submitReconciliation(finalizeImmediately: boolean) {
    setFormError(null);
    if (!canSubmit) {
      setConfirmOpen(false);
      setFormError('Periksa kembali periode dan angka hitung stok sebelum menyimpan.');
      return;
    }

    setSavingMode(finalizeImmediately ? 'FINAL' : 'DRAFT');
    try {
      const payload = {
        partnerId,
        periodStart,
        periodEnd,
        notes,
        items: computedLines.map(({ item, inp }) => ({
          productId: item.productId,
          physicalRemaining: Number(inp.physicalRemaining),
          returnedQuantity: Number(inp.returnedQuantity),
          damagedQuantity: Number(inp.damagedQuantity),
          lostQuantity: Number(inp.lostQuantity),
          returnCondition: inp.returnCondition,
          lineNotes: inp.lineNotes,
        })),
      };

      let detail: ReconciliationDetailView;

      if (initialDraft) {
        const patchRes = await fetch(`/api/reconciliations/${initialDraft.reconciliation.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const patchData = await patchRes.json().catch(() => null);
        if (!patchRes.ok) {
          setFormError(patchData?.error?.message || 'Gagal memperbarui draft rekonsiliasi.');
          setConfirmOpen(false);
          return;
        }
        detail = patchData as ReconciliationDetailView;

        if (finalizeImmediately) {
          const finRes = await fetch(
            `/api/reconciliations/${initialDraft.reconciliation.id}/finalize`,
            { method: 'POST' }
          );
          const finData = await finRes.json().catch(() => null);
          if (!finRes.ok) {
            setFormError(finData?.error?.message || 'Gagal memfinalisasi rekonsiliasi.');
            setConfirmOpen(false);
            return;
          }
          detail = finData as ReconciliationDetailView;
        }
      } else {
        const res = await fetch('/api/reconciliations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, finalizeImmediately }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setFormError(data?.error?.message || 'Gagal menyimpan rekonsiliasi.');
          setConfirmOpen(false);
          return;
        }
        detail = data as ReconciliationDetailView;
      }

      setConfirmOpen(false);
      await onSaved(detail);
    } catch {
      setFormError('Koneksi gagal saat menyimpan rekonsiliasi.');
      setConfirmOpen(false);
    } finally {
      setSavingMode(null);
    }
  }

  return (
    <Card
      title={initialDraft ? 'Ubah Draft Rekonsiliasi' : 'Buat Rekonsiliasi Stok Baru'}
      description="Masukkan sisa stok fisik, retur, rusak, dan hilang. Jumlah terjual dihitung otomatis: Terjual = Stok Tersedia - Sisa Fisik - Retur - Rusak - Hilang."
    >
      <div className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}
        {activePrepareError && <Alert tone="danger">{activePrepareError}</Alert>}

        <div className="grid gap-4 md:grid-cols-4">
          <Select
            label="Toko Mitra"
            required
            value={partnerId}
            disabled={Boolean(initialDraft)}
            onChange={(e) => setPartnerId(e.target.value)}
            options={
              activePartners.length > 0
                ? activePartners.map((p) => ({ value: p.id, label: p.name }))
                : [{ value: '', label: 'Belum ada mitra aktif' }]
            }
          />
          <Input
            label="Mulai Periode"
            type="date"
            required
            value={periodStart}
            onChange={(e) => setPeriodStart(e.target.value)}
          />
          <Input
            label="Akhir Periode"
            type="date"
            required
            value={periodEnd}
            onChange={(e) => setPeriodEnd(e.target.value)}
            error={periodEnd < periodStart ? 'Tidak boleh sebelum tanggal mulai' : undefined}
          />
          <Input
            label="Catatan"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Opsional, mis. cek stok minggu 2"
          />
        </div>

        {loadingPrepared && (
          <p className="text-sm text-[#475569]">Memuat posisi stok tersedia di toko mitra...</p>
        )}

        {activePrepared && activePrepared.items.length === 0 && (
          <Alert tone="warning" title="Tidak Ada Stok Tersedia">
            Toko mitra ini tidak memiliki stok tersisa di lokasi Toko Mitra saat ini. Catat penitipan
            terlebih dahulu sebelum melakukan rekonsiliasi.
          </Alert>
        )}

        {computedLines.length > 0 && (
          <div className="space-y-3">
            {computedLines.map(({ item, inp, calc, lineError }) => (
              <div
                key={item.productId}
                className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A]">
                      {item.productName}{' '}
                      <span className="text-xs font-normal text-[#475569]">
                        ({item.productUnit})
                      </span>
                    </p>
                    <p className="text-xs text-[#475569]">
                      {item.sourceLabel} · Harga {formatIdr(item.sellingPriceSnapshot)} · Komisi{' '}
                      {formatBps(item.commissionBpsSnapshot)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="primary" showIcon={false}>
                      Stok Tersedia: {formatQuantity(item.availableQuantity)} {item.productUnit}
                    </Badge>
                    {calc ? (
                      <Badge tone="success" showIcon={false}>
                        Terjual: {formatQuantity(calc.soldQuantity)} {item.productUnit}
                      </Badge>
                    ) : (
                      <Badge tone="danger">Hitungan Tidak Valid</Badge>
                    )}
                  </div>
                </div>

                {lineError && <Alert tone="danger">{lineError}</Alert>}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Input
                    label="Sisa Fisik"
                    type="number"
                    min={0}
                    step={1}
                    value={inp.physicalRemaining}
                    onChange={(e) =>
                      updateField(item.productId, { physicalRemaining: e.target.value })
                    }
                  />
                  <Input
                    label="Retur"
                    type="number"
                    min={0}
                    step={1}
                    value={inp.returnedQuantity}
                    onChange={(e) =>
                      updateField(item.productId, { returnedQuantity: e.target.value })
                    }
                  />
                  <Input
                    label={`Rusak (${item.damageResponsibility === 'PARTNER' ? `Mitra ${formatIdr(item.damageChargeSnapshot)}` : 'Produsen'})`}
                    type="number"
                    min={0}
                    step={1}
                    value={inp.damagedQuantity}
                    onChange={(e) =>
                      updateField(item.productId, { damagedQuantity: e.target.value })
                    }
                  />
                  <Input
                    label={`Hilang (${item.lossResponsibility === 'PARTNER' ? `Mitra ${formatIdr(item.lossChargeSnapshot)}` : 'Produsen'})`}
                    type="number"
                    min={0}
                    step={1}
                    value={inp.lostQuantity}
                    onChange={(e) =>
                      updateField(item.productId, { lostQuantity: e.target.value })
                    }
                  />
                </div>

                {Number(inp.returnedQuantity) > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input
                      label="Kondisi Barang Retur"
                      required
                      value={inp.returnCondition}
                      onChange={(e) =>
                        updateField(item.productId, { returnCondition: e.target.value })
                      }
                      placeholder="Mis. Baik / Kemasan penyok / Mendekati kadaluarsa"
                    />
                    <Input
                      label="Catatan Baris"
                      value={inp.lineNotes}
                      onChange={(e) =>
                        updateField(item.productId, { lineNotes: e.target.value })
                      }
                      placeholder="Opsional"
                    />
                  </div>
                )}

                {calc && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2 text-xs text-[#475569] tabular-nums">
                    <span>
                      Penjualan Kotor: <strong>{formatIdr(calc.grossSales)}</strong> · Komisi:{' '}
                      <strong>{formatIdr(calc.commissionAmount)}</strong> · Penjualan Bersih:{' '}
                      <strong className="text-[#0F172A]">{formatIdr(calc.netSales)}</strong>
                    </span>
                    <span>
                      Tanggungan Rusak/Hilang:{' '}
                      <strong>{formatIdr(calc.damageChargeTotal + calc.lossChargeTotal)}</strong> ·
                      Total Kewajiban:{' '}
                      <strong className="text-[#16A34A]">{formatIdr(calc.totalObligation)}</strong>
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {computedLines.length > 0 && (
          <div className="rounded-md border border-[#E2E8F0] bg-white p-4">
            <div className="grid gap-3 sm:grid-cols-5">
              <div>
                <p className="text-xs text-[#475569]">Total Terjual</p>
                <p className="text-base font-semibold text-[#0F172A] tabular-nums">
                  {formatQuantity(totals.sold)} unit
                </p>
              </div>
              <div>
                <p className="text-xs text-[#475569]">Penjualan Kotor</p>
                <p className="text-base font-semibold text-[#0F172A] tabular-nums">
                  {formatIdr(totals.grossSales)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#475569]">Komisi Mitra</p>
                <p className="text-base font-semibold text-[#475569] tabular-nums">
                  {formatIdr(totals.commission)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#475569]">Tanggungan Rusak/Hilang</p>
                <p className="text-base font-semibold text-[#D97706] tabular-nums">
                  {formatIdr(totals.charges)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#475569]">Total Kewajiban Mitra</p>
                <p className="text-base font-semibold text-[#16A34A] tabular-nums">
                  {formatIdr(totals.obligation)}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#E2E8F0] pt-4">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={savingMode !== null}>
            Batal
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={!canSubmit || savingMode !== null}
            loading={savingMode === 'DRAFT'}
            onClick={() => submitReconciliation(false)}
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
            <span>Tinjau &amp; Finalisasi</span>
          </Button>
        </div>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Finalisasi Rekonsiliasi Stok"
        description="Periksa ringkasan akhir. Setelah final, transaksi terkunci dan memperbarui mutasi stok serta transit retur."
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmOpen(false)}
              disabled={savingMode === 'FINAL'}
            >
              Kembali
            </Button>
            <Button loading={savingMode === 'FINAL'} onClick={() => submitReconciliation(true)}>
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              <span>Finalisasi Sekarang</span>
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#475569]">Toko Mitra</span>
              <span className="font-medium text-[#0F172A]">{activePrepared?.partnerName}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#475569]">Total Terjual</span>
              <span className="font-semibold text-[#0F172A]">{formatQuantity(totals.sold)} unit</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#475569]">Masuk Transit Retur</span>
              <span className="font-medium text-[#D97706]">
                {formatQuantity(totals.returned)} unit
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#475569]">Total Kewajiban Mitra</span>
              <span className="font-semibold text-[#16A34A]">{formatIdr(totals.obligation)}</span>
            </div>
          </div>
          <p className="text-xs text-[#475569]">
            Nomor referensi <strong>REK</strong> diterbitkan, stok terjual/rusak/hilang dikurangi
            dari lokasi Toko Mitra, dan barang retur masuk ke status <strong>Transit Retur</strong>{' '}
            (belum menambah stok produsen sampai diterima fisik).
          </p>
        </div>
      </Dialog>
    </Card>
  );
}
