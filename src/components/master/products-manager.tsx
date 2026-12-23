'use client';

import * as React from 'react';
import { Package, Pencil, Plus, Power, Search, Trash2 } from 'lucide-react';
import type { ProductRecord } from '@/db/schema';
import { formatBps, formatIdr } from '@/lib/money';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';

interface ProductsManagerProps {
  initialProducts: ProductRecord[];
}

interface ProductFormState {
  name: string;
  sku: string;
  defaultSellingPrice: string;
  defaultCommissionPercent: string;
  defaultDamageCharge: string;
  defaultLossCharge: string;
  unit: string;
}

const emptyForm: ProductFormState = {
  name: '',
  sku: '',
  defaultSellingPrice: '',
  defaultCommissionPercent: '',
  defaultDamageCharge: '',
  defaultLossCharge: '',
  unit: 'pcs',
};

export function ProductsManager({ initialProducts }: ProductsManagerProps) {
  const [items, setItems] = React.useState<ProductRecord[]>(initialProducts);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [feedback, setFeedback] = React.useState<{ tone: 'success' | 'danger'; message: string } | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProductRecord | null>(null);
  const [form, setForm] = React.useState<ProductFormState>(emptyForm);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [saving, setSaving] = React.useState(false);

  const [toggleTarget, setToggleTarget] = React.useState<ProductRecord | null>(null);
  const [toggling, setToggling] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<ProductRecord | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'ACTIVE' && !item.isActive) return false;
      if (statusFilter === 'INACTIVE' && item.isActive) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.sku ? item.sku.toLowerCase().includes(q) : false)
      );
    });
  }, [items, search, statusFilter]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  function openEdit(item: ProductRecord) {
    setEditing(item);
    setForm({
      name: item.name,
      sku: item.sku ?? '',
      defaultSellingPrice: String(item.defaultSellingPrice),
      defaultCommissionPercent: String(item.defaultCommissionBps / 100),
      defaultDamageCharge: item.defaultDamageCharge != null ? String(item.defaultDamageCharge) : '',
      defaultLossCharge: item.defaultLossCharge != null ? String(item.defaultLossCharge) : '',
      unit: item.unit,
    });
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  async function refreshList() {
    const res = await fetch('/api/products');
    if (res.ok) {
      const data = await res.json();
      setItems(data.products);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSaving(true);

    try {
      const payload = {
        name: form.name,
        sku: form.sku,
        defaultSellingPrice: Number(form.defaultSellingPrice),
        defaultCommissionPercent: Number(form.defaultCommissionPercent),
        defaultDamageCharge: form.defaultDamageCharge !== '' ? Number(form.defaultDamageCharge) : null,
        defaultLossCharge: form.defaultLossCharge !== '' ? Number(form.defaultLossCharge) : null,
        unit: form.unit,
      };

      const url = editing ? `/api/products/${editing.id}` : '/api/products';
      const method = editing ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setFormError(data?.error?.message || 'Gagal menyimpan data produk.');
        setFieldErrors(data?.error?.fieldErrors || {});
        return;
      }

      await refreshList();
      setFormOpen(false);
      setFeedback({
        tone: 'success',
        message: editing ? `Produk "${data.product.name}" diperbarui.` : `Produk "${data.product.name}" ditambahkan.`,
      });
    } catch {
      setFormError('Gagal menghubungi server. Periksa koneksi Anda.');
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmToggle() {
    if (!toggleTarget) return;
    setToggling(true);
    try {
      const nextActive = !toggleTarget.isActive;
      const res = await fetch(`/api/products/${toggleTarget.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({ tone: 'danger', message: data?.error?.message || 'Gagal mengubah status produk.' });
        return;
      }
      await refreshList();
      setFeedback({
        tone: 'success',
        message: nextActive
          ? `Produk "${toggleTarget.name}" diaktifkan kembali.`
          : `Produk "${toggleTarget.name}" dinonaktifkan. Riwayat transaksi tetap tersimpan.`,
      });
    } catch {
      setFeedback({ tone: 'danger', message: 'Gagal menghubungi server. Periksa koneksi Anda.' });
    } finally {
      setToggling(false);
      setToggleTarget(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/products/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setDeleteError(data?.error?.message || 'Gagal menghapus produk.');
        return;
      }
      await refreshList();
      setFeedback({
        tone: 'success',
        message: `Produk "${deleteTarget.name}" berhasil dihapus permanen.`,
      });
      setDeleteTarget(null);
    } catch {
      setDeleteError('Gagal menghubungi server. Periksa koneksi Anda.');
    } finally {
      setDeleting(false);
    }
  }

  const columns: TableColumn<ProductRecord>[] = [
    {
      key: 'name',
      header: 'Produk',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">{row.name}</p>
          {row.sku && <p className="text-xs text-[#475569]">SKU: {row.sku}</p>}
        </div>
      ),
    },
    {
      key: 'unit',
      header: 'Satuan',
      render: (row) => <span className="text-[#475569]">{row.unit}</span>,
    },
    {
      key: 'price',
      header: 'Harga Jual Default',
      align: 'right',
      render: (row) => <span className="font-medium">{formatIdr(row.defaultSellingPrice)}</span>,
    },
    {
      key: 'commission',
      header: 'Komisi Default',
      align: 'right',
      render: (row) => <span>{formatBps(row.defaultCommissionBps)}</span>,
    },
    {
      key: 'liabilityDefaults',
      header: 'Tarif Rusak / Hilang Default',
      render: (row) => (
        <div className="space-y-0.5 text-xs text-[#475569] tabular-nums">
          <p>
            Rusak:{' '}
            {row.defaultDamageCharge != null ? formatIdr(row.defaultDamageCharge) : '-'}
          </p>
          <p>
            Hilang:{' '}
            {row.defaultLossCharge != null ? formatIdr(row.defaultLossCharge) : '-'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge tone={row.isActive ? 'success' : 'neutral'}>
          {row.isActive ? 'Aktif' : 'Nonaktif'}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          <Button variant="ghost" size="sm" onClick={() => openEdit(row)}>
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ubah</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setToggleTarget(row)}
            className={row.isActive ? 'text-[#D97706] hover:bg-[#FFFBEB] hover:text-[#B45309]' : ''}
          >
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{row.isActive ? 'Nonaktifkan' : 'Aktifkan'}</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDeleteError(null);
              setDeleteTarget(row);
            }}
            className="text-[#DC2626] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Hapus</span>
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Master Produk</h1>
        </div>
        <Button variant="primary" onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah Produk</span>
        </Button>
      </div>

      {feedback && (
        <Alert tone={feedback.tone}>{feedback.message}</Alert>
      )}

      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px] sm:items-end">
          <div className="space-y-1.5">
            <label htmlFor="product-search" className="block text-sm font-medium text-[#0F172A]">
              Cari Produk
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                id="product-search"
                type="search"
                placeholder="Nama produk atau SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="block w-full rounded-md border border-[#E2E8F0] bg-white py-2 pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25"
              />
            </div>
          </div>
          <Select
            label="Filter Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
            options={[
              { value: 'ALL', label: 'Semua Status' },
              { value: 'ACTIVE', label: 'Aktif Saja' },
              { value: 'INACTIVE', label: 'Nonaktif Saja' },
            ]}
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={Package}
            title={items.length === 0 ? 'Belum ada produk' : 'Produk tidak ditemukan'}
            description={
              items.length === 0
                ? 'Tambahkan produk pertama Anda sebelum mencatat pengiriman barang konsinyasi.'
                : 'Ubah kata kunci pencarian atau filter status untuk melihat produk lain.'
            }
            action={
              items.length === 0 ? (
                <Button variant="primary" onClick={openCreate}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Tambah Produk Pertama</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <DataTable
            columns={columns}
            rows={filtered}
            rowKey={(r) => r.id}
            mobileSummary={(row) => (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-medium text-[#0F172A]">{row.name}</p>
                    <p className="text-xs text-[#475569]">
                      {row.sku ? `SKU: ${row.sku} · ` : ''}
                      Satuan: {row.unit}
                    </p>
                  </div>
                  <Badge tone={row.isActive ? 'success' : 'neutral'}>
                    {row.isActive ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#475569]">Harga / Komisi</span>
                  <span className="tabular-nums font-medium text-[#0F172A]">
                    {formatIdr(row.defaultSellingPrice)} ({formatBps(row.defaultCommissionBps)})
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <Button variant="secondary" size="sm" onClick={() => openEdit(row)}>
                    Ubah
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setToggleTarget(row)}>
                    {row.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(row);
                    }}
                    className="text-[#DC2626] hover:bg-[#FEF2F2]"
                  >
                    Hapus
                  </Button>
                </div>
              </div>
            )}
          />
        )}
      </Card>

      <Dialog
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Ubah Produk' : 'Tambah Produk Baru'}
        description="Perubahan harga/komisi hanya berlaku untuk transaksi baru, tidak mengubah transaksi historis."
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Input
            label="Nama Produk"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={fieldErrors.name?.[0]}
            placeholder="Contoh: Keripik Tempe Original 100g"
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="SKU (Opsional)"
              value={form.sku}
              onChange={(e) => setForm({ ...form, sku: e.target.value })}
              error={fieldErrors.sku?.[0]}
              placeholder="KTP-100"
            />
            <Input
              label="Satuan"
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              error={fieldErrors.unit?.[0]}
              placeholder="pcs / pack / dus"
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Harga Jual Default (Rp)"
              type="number"
              min={0}
              step={1}
              value={form.defaultSellingPrice}
              onChange={(e) => setForm({ ...form, defaultSellingPrice: e.target.value })}
              error={fieldErrors.defaultSellingPrice?.[0]}
              placeholder="15000"
              required
            />
            <Input
              label="Komisi Default (%)"
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={form.defaultCommissionPercent}
              onChange={(e) => setForm({ ...form, defaultCommissionPercent: e.target.value })}
              error={fieldErrors.defaultCommissionPercent?.[0]}
              placeholder="15"
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Tanggungan Rusak Default / Unit (Rp)"
              type="number"
              min={0}
              step={1}
              value={form.defaultDamageCharge}
              onChange={(e) => setForm({ ...form, defaultDamageCharge: e.target.value })}
              error={fieldErrors.defaultDamageCharge?.[0]}
              placeholder="Opsional (mis. HPP)"
            />
            <Input
              label="Tanggungan Hilang Default / Unit (Rp)"
              type="number"
              min={0}
              step={1}
              value={form.defaultLossCharge}
              onChange={(e) => setForm({ ...form, defaultLossCharge: e.target.value })}
              error={fieldErrors.defaultLossCharge?.[0]}
              placeholder="Opsional (mis. HPP)"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Simpan Produk'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        title={toggleTarget?.isActive ? 'Nonaktifkan Produk?' : 'Aktifkan Kembali Produk?'}
        description={
          toggleTarget?.isActive
            ? `Produk "${toggleTarget?.name}" tidak akan tersedia pada penitipan baru. Seluruh riwayat transaksi lama tetap aman.`
            : `Produk "${toggleTarget?.name}" akan tersedia kembali untuk transaksi penitipan baru.`
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setToggleTarget(null)}>
              Batal
            </Button>
            <Button
              variant={toggleTarget?.isActive ? 'destructive' : 'primary'}
              loading={toggling}
              onClick={handleConfirmToggle}
            >
              {toggleTarget?.isActive ? 'Ya, Nonaktifkan' : 'Ya, Aktifkan'}
            </Button>
          </>
        }
      />

      <Dialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleting) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
        title="Hapus Produk Permanen?"
        description={`Produk "${deleteTarget?.name}" akan dihapus permanen jika belum pernah dipakai pada transaksi atau ketentuan khusus.`}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError(null);
              }}
              disabled={deleting}
            >
              Batal
            </Button>
            <Button variant="destructive" loading={deleting} onClick={handleConfirmDelete}>
              Ya, Hapus Permanen
            </Button>
          </>
        }
      >
        {deleteError && <Alert tone="danger">{deleteError}</Alert>}
      </Dialog>
    </div>
  );
}
