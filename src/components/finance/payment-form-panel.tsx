'use client';

import * as React from 'react';
import { CheckCircle2, Wand2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatBusinessDate } from '@/lib/date';
import { formatIdr } from '@/lib/money';
import type { InvoiceListItem } from '@/modules/finance/application/invoice-service';
import type { PaymentListItem } from '@/modules/finance/application/payment-service';
import type { FinancePartnerOption } from './invoice-form-panel';
import { InvoiceStatusBadge } from './invoice-status-badge';

interface PaymentFormPanelProps {
  partners: FinancePartnerOption[];
  openInvoices: InvoiceListItem[];
  initialPartnerId?: string;
  initialInvoiceId?: string;
  onCancel: () => void;
  onSaved: (payment: PaymentListItem) => void | Promise<void>;
}

function todayWitaIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function PaymentFormPanel({
  partners,
  openInvoices,
  initialPartnerId,
  initialInvoiceId,
  onCancel,
  onSaved,
}: PaymentFormPanelProps) {
  const activePartners = React.useMemo(() => partners.filter((p) => p.isActive), [partners]);

  const [partnerId, setPartnerId] = React.useState(() => {
    if (initialPartnerId) return initialPartnerId;
    const firstWithOpen = openInvoices[0]?.partnerId;
    return firstWithOpen || activePartners[0]?.id || '';
  });
  const [paymentDate, setPaymentDate] = React.useState(() => todayWitaIso());
  const [amount, setAmount] = React.useState(() => {
    if (initialInvoiceId) {
      const target = openInvoices.find((i) => i.id === initialInvoiceId);
      if (target) return String(target.outstandingAmount);
    }
    return '';
  });
  const [paymentMethod, setPaymentMethod] = React.useState<'TRANSFER' | 'CASH' | 'QRIS' | 'OTHER'>(
    'TRANSFER'
  );
  const [reference, setReference] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [allocInputs, setAllocInputs] = React.useState<Record<string, string>>(() => {
    if (initialInvoiceId) {
      const target = openInvoices.find((i) => i.id === initialInvoiceId);
      if (target) return { [target.id]: String(target.outstandingAmount) };
    }
    return {};
  });

  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const partnerInvoices = React.useMemo(
    () => openInvoices.filter((inv) => inv.partnerId === partnerId && inv.outstandingAmount > 0),
    [openInvoices, partnerId]
  );

  const parsedAmount = Number(amount);
  const isValidAmount = Number.isSafeInteger(parsedAmount) && parsedAmount > 0;

  const totalAllocated = React.useMemo(() => {
    let sum = 0;
    for (const inv of partnerInvoices) {
      const val = Number(allocInputs[inv.id] || '0');
      if (Number.isSafeInteger(val) && val > 0) sum += val;
    }
    return sum;
  }, [partnerInvoices, allocInputs]);

  const remainingToAllocate = isValidAmount ? parsedAmount - totalAllocated : 0;

  function handleAutoAllocate() {
    if (!isValidAmount) {
      setError('Masukkan nominal pembayaran yang valid sebelum membagi otomatis.');
      return;
    }
    setError(null);
    let left = parsedAmount;
    const next: Record<string, string> = {};
    for (const inv of partnerInvoices) {
      if (left <= 0) break;
      const take = Math.min(left, inv.outstandingAmount);
      if (take > 0) {
        next[inv.id] = String(take);
        left -= take;
      }
    }
    setAllocInputs(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!isValidAmount) {
      setError('Nominal pembayaran harus bilangan bulat lebih dari 0.');
      return;
    }

    const allocations: { invoiceId: string; allocatedAmount: number }[] = [];
    for (const inv of partnerInvoices) {
      const raw = allocInputs[inv.id];
      if (!raw || raw === '0') continue;
      const val = Number(raw);
      if (!Number.isSafeInteger(val) || val < 0) {
        setError(`Alokasi untuk ${inv.invoiceNumber ?? inv.id} harus bilangan bulat.`);
        return;
      }
      if (val > inv.outstandingAmount) {
        setError(
          `Alokasi untuk ${inv.invoiceNumber ?? inv.id} melebihi sisa tagihan (${formatIdr(inv.outstandingAmount)}).`
        );
        return;
      }
      if (val > 0) {
        allocations.push({ invoiceId: inv.id, allocatedAmount: val });
      }
    }

    if (allocations.length === 0) {
      setError('Alokasikan pembayaran ke minimal satu tagihan.');
      return;
    }
    if (totalAllocated !== parsedAmount) {
      setError(
        `Total alokasi (${formatIdr(totalAllocated)}) harus sama dengan nominal pembayaran (${formatIdr(parsedAmount)}).`
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/payments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId,
          paymentDate,
          amount: parsedAmount,
          paymentMethod,
          reference,
          notes,
          allocations,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message || 'Gagal mencatat pembayaran.');
        return;
      }
      await onSaved(data.payment as PaymentListItem);
    } catch {
      setError('Koneksi gagal saat mencatat pembayaran.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title="Catat Pembayaran &amp; Alokasi Tagihan"
      description="Satu pembayaran dapat dialokasikan ke beberapa tagihan milik mitra yang sama. Seluruh nominal pembayaran harus teralokasi."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && <Alert tone="danger">{error}</Alert>}

        <div className="grid gap-4 md:grid-cols-3">
          <Select
            label="Toko Mitra"
            required
            value={partnerId}
            onChange={(e) => {
              setPartnerId(e.target.value);
              setAllocInputs({});
            }}
            options={
              activePartners.length > 0
                ? activePartners.map((p) => ({ value: p.id, label: p.name }))
                : [{ value: '', label: 'Belum ada mitra aktif' }]
            }
          />
          <Input
            label="Tanggal Pembayaran"
            type="date"
            required
            value={paymentDate}
            onChange={(e) => setPaymentDate(e.target.value)}
          />
          <Input
            label="Nominal Pembayaran (Rp)"
            type="number"
            min={1}
            step={1}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Contoh: 150000"
          />
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Select
            label="Metode Pembayaran"
            required
            value={paymentMethod}
            onChange={(e) =>
              setPaymentMethod(e.target.value as 'TRANSFER' | 'CASH' | 'QRIS' | 'OTHER')
            }
            options={[
              { value: 'TRANSFER', label: 'Transfer Bank' },
              { value: 'CASH', label: 'Tunai' },
              { value: 'QRIS', label: 'QRIS' },
              { value: 'OTHER', label: 'Lainnya' },
            ]}
          />
          <Input
            label="Referensi / No. Bukti"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Opsional, mis. TRF-12345"
          />
          <Input
            label="Catatan"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Opsional"
          />
        </div>

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Alokasi ke Tagihan Terbuka ({partnerInvoices.length})
            </h3>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleAutoAllocate}
              disabled={partnerInvoices.length === 0 || !isValidAmount}
            >
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bagi Otomatis</span>
            </Button>
          </div>

          {partnerInvoices.length === 0 ? (
            <Alert tone="warning">
              Toko mitra ini tidak memiliki tagihan berstatus Belum Dibayar atau Dibayar Sebagian.
            </Alert>
          ) : (
            <div className="divide-y divide-[#E2E8F0] rounded-md border border-[#E2E8F0] bg-[#F8FAFC]">
              {partnerInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="grid gap-3 px-4 py-3 md:grid-cols-12 md:items-center"
                >
                  <div className="md:col-span-5">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#0F172A]">{inv.invoiceNumber}</span>
                      <InvoiceStatusBadge status={inv.status} />
                    </div>
                    <p className="text-xs text-[#475569]">
                      Terbit {formatBusinessDate(inv.issueDate)} · Total{' '}
                      {formatIdr(inv.totalAmount)}
                    </p>
                  </div>
                  <div className="md:col-span-3 tabular-nums">
                    <p className="text-xs text-[#475569]">Sisa Tagihan</p>
                    <p className="font-semibold text-[#D97706]">
                      {formatIdr(inv.outstandingAmount)}
                    </p>
                  </div>
                  <div className="md:col-span-4">
                    <Input
                      label="Alokasi (Rp)"
                      type="number"
                      min={0}
                      max={inv.outstandingAmount}
                      step={1}
                      value={allocInputs[inv.id] ?? ''}
                      onChange={(e) =>
                        setAllocInputs((prev) => ({ ...prev, [inv.id]: e.target.value }))
                      }
                      placeholder="0"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#E2E8F0] bg-white p-4 tabular-nums">
          <div>
            <p className="text-xs text-[#475569]">Total Teralokasi</p>
            <p className="text-base font-semibold text-[#0F172A]">{formatIdr(totalAllocated)}</p>
          </div>
          <div>
            <p className="text-xs text-[#475569]">Sisa Belum Teralokasi</p>
            <p
              className={`text-base font-semibold ${
                remainingToAllocate === 0 && isValidAmount ? 'text-[#16A34A]' : 'text-[#DC2626]'
              }`}
            >
              {formatIdr(remainingToAllocate)}
            </p>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#E2E8F0] pt-4">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={saving}>
            Batal
          </Button>
          <Button
            type="submit"
            loading={saving}
            disabled={partnerInvoices.length === 0 || !isValidAmount || remainingToAllocate !== 0}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Simpan Pembayaran</span>
          </Button>
        </div>
      </form>
    </Card>
  );
}
