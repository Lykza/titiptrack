'use client';

import * as React from 'react';
import Link from 'next/link';
import { Eye, Pencil, Plus, Power, Search, Store, Trash2 } from 'lucide-react';
import type { PartnerListItem } from '@/modules/partners/application/partner-service';
import { formatWhatsappDisplay } from '@/modules/partners/domain/whatsapp';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';

interface PartnersManagerProps {
  initialPartners: PartnerListItem[];
}

interface PartnerFormState {
  name: string;
  whatsappNumber: string;
  address: string;
  notes: string;
}

const emptyForm: PartnerFormState = {
  name: '',
  whatsappNumber: '',
  address: '',
  notes: '',
};

export function PartnersManager({ initialPartners }: PartnersManagerProps) {
  const [items, setItems] = React.useState<PartnerListItem[]>(initialPartners);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [feedback, setFeedback] = React.useState<{ tone: 'success' | 'danger'; message: string } | null>(null);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PartnerListItem | null>(null);
  const [form, setForm] = React.useState<PartnerFormState>(emptyForm);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [saving, setSaving] = React.useState(false);

  const [toggleTarget, setToggleTarget] = React.useState<PartnerListItem | null>(null);
  const [toggling, setToggling] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<PartnerListItem | null>(null);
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
        item.whatsappNumber.toLowerCase().includes(q)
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

  function openEdit(item: PartnerListItem) {
    setEditing(item);
    setForm({
      name: item.name,
      whatsappNumber: item.whatsappNumber,
      address: item.address,
      notes: item.notes,
    });
    setFormError(null);
    setFieldErrors({});
    setFormOpen(true);
  }

  async function refreshList() {
    const res = await fetch('/api/partners');
    if (res.ok) {
      const data = await res.json();
      setItems(data.partners);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSaving(true);

    try {
      const url = editing ? `/api/partners/${editing.id}` : '/api/partners';
      const method = editing ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setFormError(data?.error?.message || 'Gagal menyimpan data toko mitra.');
        setFieldErrors(data?.error?.fieldErrors || {});
        return;
      }

      await refreshList();
      setFormOpen(false);
      setFeedback({
        tone: 'success',
        message: editing
          ? `Toko mitra "${data.partner.name}" diperbarui.`
          : `Toko mitra "${data.partner.name}" ditambahkan. Atur kesepakatan di halaman detail mitra.`,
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
      const res = await fetch(`/api/partners/${toggleTarget.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({ tone: 'danger', message: data?.error?.message || 'Gagal mengubah status mitra.' });
        return;
      }
      await refreshList();
      setFeedback({
        tone: 'success',
        message: nextActive
          ? `Toko mitra "${toggleTarget.name}" diaktifkan kembali.`
          : `Toko mitra "${toggleTarget.name}" dinonaktifkan. Riwayat transaksi tetap dipertahankan.`,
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
      const res = await fetch(`/api/partners/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setDeleteError(data?.error?.message || 'Gagal menghapus toko mitra.');
        return;
      }
      await refreshList();
      setFeedback({
        tone: 'success',
        message: `Toko mitra "${deleteTarget.name}" berhasil dihapus permanen.`,
      });
      setDeleteTarget(null);
    } catch {
      setDeleteError('Gagal menghubungi server. Periksa koneksi Anda.');
    } finally {
      setDeleting(false);
    }
  }

  const columns: TableColumn<PartnerListItem>[] = [
    {
      key: 'name',
      header: 'Toko Mitra',
      render: (row) => (
        <div>
          <Link
            href={`/partners/${row.id}`}
            className="font-medium text-[#0D9488] hover:underline"
          >
            {row.name}
          </Link>
          {row.address && <p className="text-xs text-[#475569]">{row.address}</p>}
        </div>
      ),
    },
    {
      key: 'whatsapp',
      header: 'Kontak WhatsApp',
      render: (row) => (
        <span className="tabular-nums text-[#0F172A]">
          {formatWhatsappDisplay(row.whatsappNumber)}
        </span>
      ),
    },
    {
      key: 'agreement',
      header: 'Kesepakatan Aktif',
      render: (row) =>
        row.activeAgreement ? (
          <Badge tone="info">
            v{row.activeAgreement.versionNumber} ·{' '}
            {row.activeAgreement.paymentMode === 'COMBINED' ? 'Gabungan' : 'Per Rekonsiliasi'}
          </Badge>
        ) : (
          <Badge tone="warning">Belum Diatur</Badge>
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
          <Link
            href={`/partners/${row.id}`}
            className="inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-[#0D9488] hover:bg-[#E6F7F4]"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Detail</span>
          </Link>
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
          <h1 className="text-xl font-semibold text-[#0F172A]">Toko Mitra</h1>
        </div>
        <Button variant="primary" onClick={openCreate}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tambah Mitra</span>
        </Button>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_220px] sm:items-end">
          <div className="space-y-1.5">
            <label htmlFor="partner-search" className="block text-sm font-medium text-[#0F172A]">
              Cari Toko Mitra
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]"
                aria-hidden="true"
              />
              <input
                id="partner-search"
                type="search"
                placeholder="Nama toko atau nomor WhatsApp..."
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
            icon={Store}
            title={items.length === 0 ? 'Belum ada toko mitra' : 'Toko mitra tidak ditemukan'}
            description={
              items.length === 0
                ? 'Tambahkan toko mitra pertama untuk mengatur kesepakatan dan penitipan barang.'
                : 'Ubah kata kunci pencarian atau filter status.'
            }
            action={
              items.length === 0 ? (
                <Button variant="primary" onClick={openCreate}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Tambah Mitra Pertama</span>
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
                    <Link
                      href={`/partners/${row.id}`}
                      className="font-medium text-[#0D9488] hover:underline"
                    >
                      {row.name}
                    </Link>
                    <p className="text-xs tabular-nums text-[#475569]">
                      {formatWhatsappDisplay(row.whatsappNumber)}
                    </p>
                  </div>
                  <Badge tone={row.isActive ? 'success' : 'neutral'}>
                    {row.isActive ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#475569]">Kesepakatan</span>
                  {row.activeAgreement ? (
                    <Badge tone="info">
                      v{row.activeAgreement.versionNumber} ·{' '}
                      {row.activeAgreement.paymentMode === 'COMBINED'
                        ? 'Gabungan'
                        : 'Per Rekonsiliasi'}
                    </Badge>
                  ) : (
                    <Badge tone="warning">Belum Diatur</Badge>
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <Link
                    href={`/partners/${row.id}`}
                    className="inline-flex h-8 items-center rounded-md border border-[#E2E8F0] px-2.5 text-xs font-medium text-[#0F172A]"
                  >
                    Detail
                  </Link>
                  <Button variant="secondary" size="sm" onClick={() => openEdit(row)}>
                    Ubah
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
        title={editing ? 'Ubah Data Toko Mitra' : 'Tambah Toko Mitra'}
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError && <Alert tone="danger">{formError}</Alert>}
          <Input
            label="Nama Toko Mitra"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={fieldErrors.name?.[0]}
            placeholder="Contoh: Toko Berkah Jaya"
            required
          />
          <Input
            label="Nomor WhatsApp"
            value={form.whatsappNumber}
            onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
            error={fieldErrors.whatsappNumber?.[0]}
            helperText="Masukkan format lokal (0812...) atau internasional (62812...)."
            placeholder="08123456789"
            required
          />
          <Input
            label="Alamat (Opsional)"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            error={fieldErrors.address?.[0]}
          />
          <Input
            label="Catatan (Opsional)"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            error={fieldErrors.notes?.[0]}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setFormOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              {editing ? 'Simpan Perubahan' : 'Simpan Mitra'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(toggleTarget)}
        onClose={() => setToggleTarget(null)}
        title={toggleTarget?.isActive ? 'Nonaktifkan Toko Mitra?' : 'Aktifkan Kembali Toko Mitra?'}
        description={
          toggleTarget?.isActive
            ? `Toko "${toggleTarget?.name}" tidak akan tersedia pada penitipan baru. Riwayat transaksi & tagihan lama tetap dipertahankan.`
            : `Toko "${toggleTarget?.name}" akan aktif kembali untuk kerja sama konsinyasi.`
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
        title="Hapus Toko Mitra Permanen?"
        description={`Toko "${deleteTarget?.name}" akan dihapus permanen jika belum memiliki kesepakatan atau riwayat transaksi.`}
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
