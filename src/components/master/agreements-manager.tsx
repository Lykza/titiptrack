'use client';

import * as React from 'react';
import Link from 'next/link';
import { Handshake, Package, Plus, Trash2 } from 'lucide-react';
import type { ProductRecord } from '@/db/schema';
import type {
  AgreementOverviewRow,
  PartnerProductOverviewRow,
} from '@/modules/agreements/application/agreement-service';
import type { PartnerListItem } from '@/modules/partners/application/partner-service';
import { formatBusinessDate } from '@/lib/date';
import { formatBps, formatIdr } from '@/lib/money';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { AgreementVersionDialog } from './agreement-version-dialog';
import { PartnerProductOverrideDialog } from './partner-product-override-dialog';

interface AgreementsManagerProps {
  initialAgreements: AgreementOverviewRow[];
  partners: PartnerListItem[];
  initialOverrides: PartnerProductOverviewRow[];
  activeProducts: ProductRecord[];
}

export function AgreementsManager({
  initialAgreements,
  partners,
  initialOverrides,
  activeProducts,
}: AgreementsManagerProps) {
  const [rows, setRows] = React.useState<AgreementOverviewRow[]>(initialAgreements);
  const [overrides, setOverrides] = React.useState<PartnerProductOverviewRow[]>(initialOverrides);
  const [activeTab, setActiveTab] = React.useState<'AGREEMENTS' | 'PRODUCT_OVERRIDES'>('AGREEMENTS');
  const [partnerFilter, setPartnerFilter] = React.useState('ALL');
  const [statusFilter, setStatusFilter] = React.useState<'ALL' | 'ACTIVE'>('ACTIVE');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [overrideOpen, setOverrideOpen] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const activePartners = React.useMemo(
    () => partners.filter((p) => p.isActive).map((p) => ({ id: p.id, name: p.name })),
    [partners]
  );

  const filteredAgreements = React.useMemo(() => {
    return rows.filter((row) => {
      if (partnerFilter !== 'ALL' && row.partnerId !== partnerFilter) return false;
      if (statusFilter === 'ACTIVE' && row.status !== 'ACTIVE') return false;
      return true;
    });
  }, [rows, partnerFilter, statusFilter]);

  const filteredOverrides = React.useMemo(() => {
    return overrides.filter((row) => {
      if (partnerFilter !== 'ALL' && row.partnerId !== partnerFilter) return false;
      return true;
    });
  }, [overrides, partnerFilter]);

  async function refreshAll() {
    const [agrRes, ovRes] = await Promise.all([
      fetch('/api/agreements'),
      fetch('/api/partner-products'),
    ]);
    if (agrRes.ok) {
      const data = await agrRes.json();
      setRows(data.agreements);
    }
    if (ovRes.ok) {
      const data = await ovRes.json();
      setOverrides(data.overrides);
    }
  }

  async function handleDeactivateOverride(id: string) {
    try {
      const res = await fetch(`/api/partner-products/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data?.error?.message || 'Gagal menonaktifkan ketentuan khusus produk.',
        });
        return;
      }
      await refreshAll();
      setFeedback({ tone: 'success', message: 'Ketentuan khusus produk dinonaktifkan.' });
    } catch {
      setFeedback({ tone: 'danger', message: 'Gagal menghubungi server. Periksa koneksi Anda.' });
    }
  }

  const agreementColumns: TableColumn<AgreementOverviewRow>[] = [
    {
      key: 'partner',
      header: 'Toko Mitra',
      render: (row) => (
        <Link href={`/partners/${row.partnerId}`} className="font-medium text-[#0D9488] hover:underline">
          {row.partnerName}
        </Link>
      ),
    },
    {
      key: 'version',
      header: 'Versi',
      render: (row) => <span className="font-medium">v{row.versionNumber}</span>,
    },
    {
      key: 'effective',
      header: 'Berlaku',
      render: (row) => (
        <span>
          {formatBusinessDate(row.effectiveFrom)}
          {row.effectiveUntil ? ` – ${formatBusinessDate(row.effectiveUntil)}` : ''}
        </span>
      ),
    },
    {
      key: 'paymentMode',
      header: 'Pola Tagihan',
      render: (row) =>
        row.paymentMode === 'COMBINED' ? 'Gabungan' : 'Per Rekonsiliasi',
    },
    {
      key: 'liability',
      header: 'Rusak / Hilang',
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          <p>
            Rusak:{' '}
            {row.damageResponsibility === 'PARTNER'
              ? row.damageChargeValue != null
                ? `Mitra (${formatIdr(row.damageChargeValue)})`
                : 'Mitra (Sesuai Produk)'
              : 'Produsen'}
          </p>
          <p>
            Hilang:{' '}
            {row.lossResponsibility === 'PARTNER'
              ? row.lossChargeValue != null
                ? `Mitra (${formatIdr(row.lossChargeValue)})`
                : 'Mitra (Sesuai Produk)'
              : 'Produsen'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge tone={row.status === 'ACTIVE' ? 'success' : 'neutral'}>
          {row.status === 'ACTIVE' ? 'Aktif' : 'Digantikan'}
        </Badge>
      ),
    },
  ];

  const overrideColumns: TableColumn<PartnerProductOverviewRow>[] = [
    {
      key: 'partner',
      header: 'Toko Mitra',
      render: (row) => (
        <Link href={`/partners/${row.partnerId}`} className="font-medium text-[#0D9488] hover:underline">
          {row.partnerName}
        </Link>
      ),
    },
    {
      key: 'product',
      header: 'Produk',
      render: (row) => (
        <div>
          <p className="font-medium text-[#0F172A]">{row.productName}</p>
          <p className="text-xs text-[#475569]">
            {row.productSku ? `SKU: ${row.productSku} · ` : ''}
            {row.productUnit}
          </p>
        </div>
      ),
    },
    {
      key: 'pricing',
      header: 'Harga & Komisi Khusus',
      render: (row) => (
        <div className="space-y-0.5 text-xs tabular-nums">
          <p>
            Harga:{' '}
            {row.sellingPrice != null
              ? formatIdr(row.sellingPrice)
              : `Default (${formatIdr(row.defaultSellingPrice)})`}
          </p>
          <p>
            Komisi:{' '}
            {row.commissionBps != null
              ? formatBps(row.commissionBps)
              : `Default (${formatBps(row.defaultCommissionBps)})`}
          </p>
        </div>
      ),
    },
    {
      key: 'charges',
      header: 'Tanggungan Rusak / Hilang',
      render: (row) => (
        <div className="space-y-0.5 text-xs tabular-nums">
          <p>
            Rusak:{' '}
            {row.damageChargeValue != null
              ? formatIdr(row.damageChargeValue)
              : row.defaultDamageCharge != null
                ? `Default Produk (${formatIdr(row.defaultDamageCharge)})`
                : 'Ikut Kesepakatan'}
          </p>
          <p>
            Hilang:{' '}
            {row.lossChargeValue != null
              ? formatIdr(row.lossChargeValue)
              : row.defaultLossCharge != null
                ? `Default Produk (${formatIdr(row.defaultLossCharge)})`
                : 'Ikut Kesepakatan'}
          </p>
        </div>
      ),
    },
    {
      key: 'effective',
      header: 'Berlaku Mulai',
      render: (row) => <span>{formatBusinessDate(row.effectiveFrom)}</span>,
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => handleDeactivateOverride(row.id)}
          className="text-[#DC2626] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Nonaktifkan</span>
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Kesepakatan Mitra</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={activePartners.length === 0 || activeProducts.length === 0}
            onClick={() => setOverrideOpen(true)}
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            <span>Atur Ketentuan Produk</span>
          </Button>
          <Button
            variant="primary"
            disabled={activePartners.length === 0}
            onClick={() => setDialogOpen(true)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Buat Versi Kesepakatan</span>
          </Button>
        </div>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      <Tabs
        ariaLabel="Jenis pengaturan kesepakatan"
        value={activeTab}
        onChange={(next) => setActiveTab(next as 'AGREEMENTS' | 'PRODUCT_OVERRIDES')}
        items={[
          { key: 'AGREEMENTS', label: 'Kesepakatan Umum Mitra', count: rows.length },
          {
            key: 'PRODUCT_OVERRIDES',
            label: 'Ketentuan Khusus Produk',
            count: overrides.length,
          },
        ]}
      />

      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-2">
          <Select
            label="Toko Mitra"
            value={partnerFilter}
            onChange={(e) => setPartnerFilter(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Mitra' },
              ...partners.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          {activeTab === 'AGREEMENTS' && (
            <Select
              label="Tampilkan Versi"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE')}
              options={[
                { value: 'ACTIVE', label: 'Versi Aktif Saja' },
                { value: 'ALL', label: 'Semua Riwayat Versi' },
              ]}
            />
          )}
        </div>

        {activeTab === 'AGREEMENTS' ? (
          filteredAgreements.length === 0 ? (
            <EmptyState
              icon={Handshake}
              title="Belum ada kesepakatan"
              description={
                activePartners.length === 0
                  ? 'Tambahkan toko mitra terlebih dahulu pada menu Toko Mitra.'
                  : 'Buat versi kesepakatan pertama untuk mengatur pola tagihan dan tanggungan mitra.'
              }
              action={
                activePartners.length > 0 ? (
                  <Button variant="primary" onClick={() => setDialogOpen(true)}>
                    Buat Kesepakatan Pertama
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <DataTable columns={agreementColumns} rows={filteredAgreements} rowKey={(r) => r.id} />
          )
        ) : filteredOverrides.length === 0 ? (
          <EmptyState
            icon={Package}
            title="Belum ada ketentuan khusus produk"
            description="Jika mitra memiliki harga, komisi, atau tanggungan rusak/hilang berbeda untuk produk tertentu, atur di sini."
            action={
              activePartners.length > 0 && activeProducts.length > 0 ? (
                <Button variant="secondary" onClick={() => setOverrideOpen(true)}>
                  Atur Ketentuan Produk
                </Button>
              ) : undefined
            }
          />
        ) : (
          <DataTable columns={overrideColumns} rows={filteredOverrides} rowKey={(r) => r.id} />
        )}
      </Card>

      <AgreementVersionDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        partners={activePartners}
        onSuccess={async () => {
          await refreshAll();
          setFeedback({ tone: 'success', message: 'Versi kesepakatan baru berhasil disimpan.' });
        }}
      />

      <PartnerProductOverrideDialog
        open={overrideOpen}
        onClose={() => setOverrideOpen(false)}
        partners={activePartners}
        products={activeProducts}
        onSuccess={async () => {
          await refreshAll();
          setActiveTab('PRODUCT_OVERRIDES');
          setFeedback({ tone: 'success', message: 'Ketentuan khusus produk berhasil disimpan.' });
        }}
      />
    </div>
  );
}
