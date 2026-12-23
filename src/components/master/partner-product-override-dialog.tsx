'use client';

import * as React from 'react';
import type { ProductRecord } from '@/db/schema';
import { formatBps, formatIdr } from '@/lib/money';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

interface PartnerOption {
  id: string;
  name: string;
}

export interface PartnerProductOverrideDialogProps {
  open: boolean;
  onClose: () => void;
  partners: PartnerOption[];
  fixedPartnerId?: string;
  products: ProductRecord[];
  onSuccess: () => void | Promise<void>;
}

function todayWitaIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function PartnerProductOverrideForm({
  onClose,
  partners,
  fixedPartnerId,
  products,
  onSuccess,
}: Omit<PartnerProductOverrideDialogProps, 'open'>) {
  const [partnerId, setPartnerId] = React.useState(fixedPartnerId || partners[0]?.id || '');
  const [productId, setProductId] = React.useState(products[0]?.id || '');
  const [sellingPrice, setSellingPrice] = React.useState('');
  const [commissionPercent, setCommissionPercent] = React.useState('');
  const [damageChargeValue, setDamageChargeValue] = React.useState('');
  const [lossChargeValue, setLossChargeValue] = React.useState('');
  const [effectiveFrom, setEffectiveFrom] = React.useState(() => todayWitaIso());
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);

  const selectedProduct = React.useMemo(
    () => products.find((p) => p.id === productId) ?? null,
    [products, productId]
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await fetch('/api/partner-products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          partnerId,
          productId,
          sellingPrice: sellingPrice !== '' ? Number(sellingPrice) : null,
          commissionPercent: commissionPercent !== '' ? Number(commissionPercent) : null,
          damageChargeValue: damageChargeValue !== '' ? Number(damageChargeValue) : null,
          lossChargeValue: lossChargeValue !== '' ? Number(lossChargeValue) : null,
          effectiveFrom,
          effectiveUntil: null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message || 'Gagal menyimpan ketentuan khusus produk.');
        return;
      }

      await onSuccess();
      onClose();
    } catch {
      setError('Gagal menghubungi server.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
      {error && <Alert tone="danger">{error}</Alert>}

      {!fixedPartnerId && (
        <Select
          label="Toko Mitra"
          value={partnerId}
          onChange={(e) => setPartnerId(e.target.value)}
          options={partners.map((p) => ({ value: p.id, label: p.name }))}
          required
        />
      )}

      <Select
        label="Produk"
        value={productId}
        onChange={(e) => setProductId(e.target.value)}
        options={products.map((p) => ({
          value: p.id,
          label: `${p.name} (Default: ${formatIdr(p.defaultSellingPrice)}, ${formatBps(p.defaultCommissionBps)})`,
        }))}
        required
      />

      {selectedProduct && (
        <div className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569] tabular-nums">
          Default produk: Harga {formatIdr(selectedProduct.defaultSellingPrice)} · Komisi{' '}
          {formatBps(selectedProduct.defaultCommissionBps)} · Rusak{' '}
          {selectedProduct.defaultDamageCharge != null
            ? formatIdr(selectedProduct.defaultDamageCharge)
            : 'belum diatur'}{' '}
          · Hilang{' '}
          {selectedProduct.defaultLossCharge != null
            ? formatIdr(selectedProduct.defaultLossCharge)
            : 'belum diatur'}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Harga Jual Khusus (Rp)"
          type="number"
          min={0}
          step={1}
          value={sellingPrice}
          onChange={(e) => setSellingPrice(e.target.value)}
          placeholder="Opsional"
        />
        <Input
          label="Komisi Khusus (%)"
          type="number"
          min={0}
          max={100}
          step="0.01"
          value={commissionPercent}
          onChange={(e) => setCommissionPercent(e.target.value)}
          placeholder="Opsional"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Tanggungan Rusak/Unit (Rp)"
          type="number"
          min={0}
          step={1}
          value={damageChargeValue}
          onChange={(e) => setDamageChargeValue(e.target.value)}
          placeholder="Opsional"
        />
        <Input
          label="Tanggungan Hilang/Unit (Rp)"
          type="number"
          min={0}
          step={1}
          value={lossChargeValue}
          onChange={(e) => setLossChargeValue(e.target.value)}
          placeholder="Opsional"
        />
      </div>

      <Input
        label="Berlaku Mulai"
        type="date"
        value={effectiveFrom}
        onChange={(e) => setEffectiveFrom(e.target.value)}
        required
      />

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={saving}
          disabled={!partnerId || !productId}
        >
          Simpan Ketentuan
        </Button>
      </div>
    </form>
  );
}

export function PartnerProductOverrideDialog({
  open,
  onClose,
  partners,
  fixedPartnerId,
  products,
  onSuccess,
}: PartnerProductOverrideDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Ketentuan Khusus Produk"
      description="Kosongkan kolom yang tetap mengikuti nilai default produk atau kesepakatan mitra."
    >
      {open && (
        <PartnerProductOverrideForm
          key={`${fixedPartnerId || partners[0]?.id || ''}-${products[0]?.id || ''}`}
          onClose={onClose}
          partners={partners}
          fixedPartnerId={fixedPartnerId}
          products={products}
          onSuccess={onSuccess}
        />
      )}
    </Dialog>
  );
}
