'use client';

import * as React from 'react';
import { Boxes, CheckCircle2, Save } from 'lucide-react';
import type { ProductRecord } from '@/db/schema';
import { todayBusinessDate } from '@/lib/date';
import { calculateBpsAmount, formatBps, formatIdr, formatQuantity } from '@/lib/money';
import type {
  ConsignmentDetailView,
  ProductDistributionPreview,
} from '@/modules/consignments/application/consignment-service';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

interface BatchConsignmentPanelProps {
  products: ProductRecord[];
  onCancel: () => void;
  onSaved: (details: ConsignmentDetailView[]) => void | Promise<void>;
}

interface PartnerAllocationDraft {
  selected: boolean;
  quantity: string;
  lineNotes: string;
}

export function BatchConsignmentPanel({
  products,
  onCancel,
  onSaved,
}: BatchConsignmentPanelProps) {
  const [productId, setProductId] = React.useState(products[0]?.id ?? '');
  const [consignmentDate, setConsignmentDate] = React.useState(todayBusinessDate);
  const [notes, setNotes] = React.useState('');
  const [uniformQty, setUniformQty] = React.useState('10');

  const [preview, setPreview] = React.useState<ProductDistributionPreview | null>(null);
  const [loadedKey, setLoadedKey] = React.useState('');
  const [allocations, setAllocations] = React.useState<Record<string, PartnerAllocationDraft>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [savingMode, setSavingMode] = React.useState<'DRAFT' | 'CONFIRM' | null>(null);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const previewKey =
    productId && /^\d{4}-\d{2}-\d{2}$/.test(consignmentDate)
      ? `${productId}:${consignmentDate}`
      : '';
  const loadingPreview = Boolean(previewKey) && loadedKey !== previewKey;

  React.useEffect(() => {
    if (!previewKey) {
      return;
    }

    let cancelled = false;

    fetch(
      `/api/consignments/preview-distribution?productId=${encodeURIComponent(productId)}&date=${encodeURIComponent(consignmentDate)}`
    )
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok) {
          setFormError(data?.error?.message || 'Gagal memuat pratinjau distribusi produk.');
          setPreview(null);
          return;
        }
        const nextPreview = data as ProductDistributionPreview;
        setFormError(null);
        setPreview(nextPreview);
        setAllocations((prev) => {
          const next: Record<string, PartnerAllocationDraft> = {};
          for (const term of nextPreview.partnerTerms) {
            const existing = prev[term.partnerId];
            next[term.partnerId] = {
              selected: term.agreementError ? false : Boolean(existing?.selected),
              quantity: existing?.quantity ?? '',
              lineNotes: existing?.lineNotes ?? '',
            };
          }
          return next;
        });
      })
      .catch(() => {
        if (!cancelled) {
          setFormError('Gagal memuat pratinjau distribusi produk.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(previewKey);
      });

    return () => {
      cancelled = true;
    };
  }, [previewKey, productId, consignmentDate]);

  const eligibleTerms = React.useMemo(
    () => (preview?.partnerTerms ?? []).filter((t) => !t.agreementError),
    [preview]
  );

  const selectedEntries = React.useMemo(() => {
    if (!preview) return [];
    return preview.partnerTerms
      .filter((t) => !t.agreementError && allocations[t.partnerId]?.selected)
      .map((term) => {
        const draft = allocations[term.partnerId]!;
        const qtyNum = Number(draft.quantity);
        return {
          term,
          quantity: Number.isInteger(qtyNum) && qtyNum > 0 ? qtyNum : 0,
          rawQty: draft.quantity,
          lineNotes: draft.lineNotes,
        };
      });
  }, [preview, allocations]);

  const totals = React.useMemo(() => {
    let totalUnits = 0;
    let totalGross = 0;
    let totalNet = 0;
    for (const item of selectedEntries) {
      totalUnits += item.quantity;
      const gross = item.quantity * item.term.sellingPrice;
      const comm = calculateBpsAmount(gross, item.term.commissionBps);
      totalGross += gross;
      totalNet += gross - comm;
    }
    return { totalUnits, totalGross, totalNet };
  }, [selectedEntries]);

  function toggleAllEligible(selectAll: boolean) {
    setAllocations((prev) => {
      const next = { ...prev };
      for (const term of eligibleTerms) {
        const current = next[term.partnerId] ?? { selected: false, quantity: '', lineNotes: '' };
        next[term.partnerId] = {
          ...current,
          selected: selectAll,
          quantity: selectAll && current.quantity === '' ? uniformQty || '1' : current.quantity,
        };
      }
      return next;
    });
  }

  function applyUniformQuantity() {
    const qty = Number(uniformQty);
    if (!Number.isInteger(qty) || qty < 1) {
      setFormError('Jumlah seragam harus bilangan bulat minimal 1.');
      return;
    }
    setFormError(null);
    setAllocations((prev) => {
      const next = { ...prev };
      for (const term of eligibleTerms) {
        if (next[term.partnerId]?.selected) {
          next[term.partnerId] = {
            ...next[term.partnerId],
            quantity: String(qty),
          };
        }
      }
      return next;
    });
  }

  function validateBeforeSubmit(): boolean {
    if (!productId) {
      setFormError('Pilih produk terlebih dahulu.');
      return false;
    }
    if (selectedEntries.length === 0) {
      setFormError('Pilih minimal satu toko mitra yang aktif kesepakatannya.');
      return false;
    }
    const invalid = selectedEntries.find((e) => e.quantity < 1);
    if (invalid) {
      setFormError(`Isi jumlah minimal 1 untuk toko "${invalid.term.partnerName}".`);
      return false;
    }
    setFormError(null);
    return true;
  }

  async function submitBatch(confirmImmediately: boolean) {
    if (!validateBeforeSubmit()) return;
    setSavingMode(confirmImmediately ? 'CONFIRM' : 'DRAFT');
    setFormError(null);

    try {
      const res = await fetch('/api/consignments/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId,
          consignmentDate,
          notes,
          confirmImmediately,
          allocations: selectedEntries.map((entry) => ({
            partnerId: entry.term.partnerId,
            quantity: entry.quantity,
            lineNotes: entry.lineNotes,
          })),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFormError(data?.error?.message || 'Gagal menyimpan distribusi massal.');
        setConfirmOpen(false);
        return;
      }

      setConfirmOpen(false);
      await onSaved(data.consignments as ConsignmentDetailView[]);
    } catch {
      setFormError('Gagal menghubungi server. Periksa koneksi Anda.');
    } finally {
      setSavingMode(null);
    }
  }

  return (
    <Card
      title="Distribusi Massal: 1 Produk ke Banyak Toko"
      description="Pilih 1 produk lalu tentukan jumlah pengiriman untuk beberapa toko mitra sekaligus. Sistem tetap menerbitkan nota TTP dan catatan mutasi terpisah per toko."
    >
      <div className="space-y-4">
        {formError && <Alert tone="danger">{formError}</Alert>}

        <div className="grid gap-3 md:grid-cols-4">
          <div className="md:col-span-2">
            <Select
              label="Produk yang Didistribusikan"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              options={products.map((p) => ({
                value: p.id,
                label: `${p.name} (${formatIdr(p.defaultSellingPrice)} / ${p.unit})`,
              }))}
              required
            />
          </div>
          <Input
            label="Tanggal Penitipan"
            type="date"
            value={consignmentDate}
            onChange={(e) => setConsignmentDate(e.target.value)}
            required
          />
          <Input
            label="Catatan Umum (Opsional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Mis. Pengiriman rutin Jumat"
          />
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={eligibleTerms.length === 0}
              onClick={() => toggleAllEligible(true)}
            >
              Pilih Semua Toko Valid ({eligibleTerms.length})
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={selectedEntries.length === 0}
              onClick={() => toggleAllEligible(false)}
            >
              Kosongkan Pilihan
            </Button>
          </div>
          <div className="flex items-end gap-2">
            <div className="w-36">
              <Input
                label="Jumlah Seragam"
                type="number"
                min={1}
                step={1}
                value={uniformQty}
                onChange={(e) => setUniformQty(e.target.value)}
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={selectedEntries.length === 0}
              onClick={applyUniformQuantity}
              className="mb-0.5"
            >
              Terapkan ke Terpilih
            </Button>
          </div>
        </div>

        {loadingPreview ? (
          <p className="py-4 text-sm text-[#475569]">Memuat ketentuan masing-masing toko mitra...</p>
        ) : !preview || preview.partnerTerms.length === 0 ? (
          <Alert tone="warning">Belum ada toko mitra aktif untuk dipilih.</Alert>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[#E2E8F0]">
            <table className="w-full border-collapse text-center text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                  <th className="w-10 px-3 py-2.5 text-center align-middle text-xs font-semibold uppercase text-[#475569]">
                    Pilih
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle text-xs font-semibold uppercase text-[#475569]">
                    Toko Mitra
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle text-xs font-semibold uppercase text-[#475569]">
                    Harga &amp; Komisi
                  </th>
                  <th className="w-32 px-3 py-2.5 text-center align-middle text-xs font-semibold uppercase text-[#475569]">
                    Jumlah ({preview.product.unit})
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle text-xs font-semibold uppercase text-[#475569]">
                    Catatan Baris
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {preview.partnerTerms.map((term) => {
                  const disabled = Boolean(term.agreementError);
                  const draft = allocations[term.partnerId] ?? {
                    selected: false,
                    quantity: '',
                    lineNotes: '',
                  };
                  return (
                    <tr
                      key={term.partnerId}
                      className={
                        disabled
                          ? 'bg-[#F8FAFC] opacity-70'
                          : draft.selected
                            ? 'bg-[#E6F7F4]/40'
                            : 'hover:bg-[#F8FAFC]'
                      }
                    >
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          aria-label={`Pilih ${term.partnerName}`}
                          disabled={disabled}
                          checked={draft.selected}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setAllocations((prev) => ({
                              ...prev,
                              [term.partnerId]: {
                                ...draft,
                                selected: checked,
                                quantity:
                                  checked && draft.quantity === '' ? uniformQty || '1' : draft.quantity,
                              },
                            }));
                          }}
                          className="h-4 w-4 rounded border-[#D7E8E5] accent-[#0D9488] text-[#0D9488] focus:ring-[#0D9488]"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-medium text-[#0F172A]">{term.partnerName}</span>
                          {term.agreementVersionNumber && (
                            <Badge tone="neutral" showIcon={false}>
                              v{term.agreementVersionNumber}
                            </Badge>
                          )}
                          {term.hasPartnerOverride && (
                            <Badge tone="primary" showIcon={false}>
                              Khusus
                            </Badge>
                          )}
                        </div>
                        {term.agreementError && (
                          <p className="mt-0.5 text-xs text-[#B45309]">{term.agreementError}</p>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-[#475569] tabular-nums">
                        {formatIdr(term.sellingPrice)} · Komisi {formatBps(term.commissionBps)}
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="number"
                          min={0}
                          step={1}
                          disabled={disabled}
                          aria-label={`Jumlah untuk ${term.partnerName}`}
                          value={draft.quantity}
                          placeholder="0"
                          onChange={(e) => {
                            const val = e.target.value;
                            const num = Number(val);
                            setAllocations((prev) => ({
                              ...prev,
                              [term.partnerId]: {
                                ...draft,
                                quantity: val,
                                selected: val !== '' && Number.isFinite(num) && num > 0 ? true : draft.selected,
                              },
                            }));
                          }}
                          className="block w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-sm text-[#0F172A] tabular-nums focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 disabled:bg-[#F1F5F9]"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <input
                          type="text"
                          disabled={disabled}
                          aria-label={`Catatan untuk ${term.partnerName}`}
                          value={draft.lineNotes}
                          placeholder="Opsional"
                          onChange={(e) =>
                            setAllocations((prev) => ({
                              ...prev,
                              [term.partnerId]: { ...draft, lineNotes: e.target.value },
                            }))
                          }
                          className="block w-full rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-sm text-[#0F172A] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 disabled:bg-[#F1F5F9]"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
          <div className="text-sm text-[#475569] tabular-nums">
            <span className="font-semibold text-[#0F172A]">{selectedEntries.length}</span> toko
            dipilih · Total{' '}
            <span className="font-semibold text-[#0F172A]">
              {formatQuantity(totals.totalUnits)} {preview?.product.unit ?? 'unit'}
            </span>{' '}
            · Est. Jual{' '}
            <span className="font-semibold text-[#0F172A]">{formatIdr(totals.totalGross)}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" onClick={onCancel} disabled={savingMode !== null}>
              Batal
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={selectedEntries.length === 0 || savingMode !== null}
              loading={savingMode === 'DRAFT'}
              onClick={() => submitBatch(false)}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Simpan Semua Draft</span>
            </Button>
            <Button
              type="button"
              disabled={selectedEntries.length === 0 || savingMode !== null}
              onClick={() => {
                if (validateBeforeSubmit()) setConfirmOpen(true);
              }}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Tinjau &amp; Konfirmasi Semua</span>
            </Button>
          </div>
        </div>
      </div>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Konfirmasi Distribusi Massal"
        description={`Akan menerbitkan ${selectedEntries.length} nota penitipan (TTP) terpisah dan menambah stok masing-masing toko mitra.`}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setConfirmOpen(false)}
              disabled={savingMode === 'CONFIRM'}
            >
              Kembali
            </Button>
            <Button loading={savingMode === 'CONFIRM'} onClick={() => submitBatch(true)}>
              <Boxes className="h-4 w-4" aria-hidden="true" />
              <span>Konfirmasi Semua Sekarang</span>
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm tabular-nums">
          <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-[#475569]">Produk</span>
              <span className="font-medium text-[#0F172A]">{preview?.product.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#475569]">Tanggal</span>
              <span className="font-medium text-[#0F172A]">{consignmentDate}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#475569]">Jumlah Toko / Total Unit</span>
              <span className="font-semibold text-[#0F172A]">
                {selectedEntries.length} toko · {formatQuantity(totals.totalUnits)}{' '}
                {preview?.product.unit}
              </span>
            </div>
          </div>
          <ul className="max-h-48 divide-y divide-[#E2E8F0] overflow-y-auto text-xs">
            {selectedEntries.map((entry) => (
              <li key={entry.term.partnerId} className="flex justify-between py-1.5">
                <span className="font-medium text-[#0F172A]">{entry.term.partnerName}</span>
                <span className="text-[#475569]">
                  {formatQuantity(entry.quantity)} {preview?.product.unit}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Dialog>
    </Card>
  );
}
