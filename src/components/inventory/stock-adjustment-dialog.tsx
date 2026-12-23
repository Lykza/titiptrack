'use client';

import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

export interface InventoryPartnerOption {
  id: string;
  name: string;
  isActive: boolean;
}

export interface InventoryProductOption {
  id: string;
  name: string;
  unit: string;
  isActive: boolean;
}

interface StockAdjustmentDialogProps {
  open: boolean;
  onClose: () => void;
  partners: InventoryPartnerOption[];
  products: InventoryProductOption[];
  onSuccess: () => void | Promise<void>;
}

function StockAdjustmentForm({
  onClose,
  partners,
  products,
  onSuccess,
}: Omit<StockAdjustmentDialogProps, 'open'>) {
  const activePartners = React.useMemo(() => partners.filter((p) => p.isActive), [partners]);
  const activeProducts = React.useMemo(() => products.filter((p) => p.isActive), [products]);

  const [location, setLocation] = React.useState<'PARTNER' | 'PRODUCER'>('PARTNER');
  const [direction, setDirection] = React.useState<'INCREASE' | 'DECREASE'>('INCREASE');
  const [partnerId, setPartnerId] = React.useState(activePartners[0]?.id || '');
  const [productId, setProductId] = React.useState(activeProducts[0]?.id || '');
  const [quantity, setQuantity] = React.useState('1');
  const [reason, setReason] = React.useState('');
  const [notes, setNotes] = React.useState('');

  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [saving, setSaving] = React.useState(false);

  const selectedProduct = activeProducts.find((p) => p.id === productId);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);

    try {
      const res = await fetch('/api/inventory/adjustments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          location,
          direction,
          partnerId: location === 'PARTNER' ? partnerId : null,
          productId,
          quantity: Number(quantity),
          reason,
          notes,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message || 'Gagal mencatat penyesuaian stok.');
        setFieldErrors(data?.error?.fieldErrors || {});
        return;
      }

      await onSuccess();
      onClose();
    } catch {
      setError('Koneksi gagal saat mencatat penyesuaian stok.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Alert tone="danger">{error}</Alert>}

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Lokasi Stok"
          required
          value={location}
          onChange={(e) => setLocation(e.target.value as 'PARTNER' | 'PRODUCER')}
          options={[
            { value: 'PARTNER', label: 'Toko Mitra' },
            { value: 'PRODUCER', label: 'Produsen' },
          ]}
          error={fieldErrors.location?.[0]}
        />
        <Select
          label="Arah Penyesuaian"
          required
          value={direction}
          onChange={(e) => setDirection(e.target.value as 'INCREASE' | 'DECREASE')}
          options={[
            { value: 'INCREASE', label: 'Tambah Stok (+)' },
            { value: 'DECREASE', label: 'Kurangi Stok (-)' },
          ]}
          error={fieldErrors.direction?.[0]}
        />
      </div>

      {location === 'PARTNER' && (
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
      )}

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
            error={fieldErrors.productId?.[0]}
          />
        </div>
        <Input
          label={selectedProduct ? `Jumlah (${selectedProduct.unit})` : 'Jumlah'}
          type="number"
          min={1}
          step={1}
          required
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          error={fieldErrors.quantity?.[0]}
        />
      </div>

      <Input
        label="Alasan Penyesuaian"
        required
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Mis. koreksi selisih hitung awal atau stok awal mitra"
        helperText="Wajib diisi (min. 3 karakter) untuk jejak audit."
        error={fieldErrors.reason?.[0]}
      />

      <Input
        label="Catatan Tambahan"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Opsional"
        error={fieldErrors.notes?.[0]}
      />

      <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] pt-3">
        <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
          Batal
        </Button>
        <Button
          type="submit"
          loading={saving}
          disabled={!productId || (location === 'PARTNER' && !partnerId)}
        >
          Simpan Penyesuaian
        </Button>
      </div>
    </form>
  );
}

export function StockAdjustmentDialog({
  open,
  onClose,
  partners,
  products,
  onSuccess,
}: StockAdjustmentDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Penyesuaian Stok (Koreksi)"
      description="Menambahkan catatan koreksi baru pada riwayat mutasi stok tanpa mengubah atau menghapus pergerakan sebelumnya."
    >
      {open && (
        <StockAdjustmentForm
          key="adjustment-form"
          onClose={onClose}
          partners={partners}
          products={products}
          onSuccess={onSuccess}
        />
      )}
    </Dialog>
  );
}
