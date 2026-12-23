'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowLeft, Handshake, Plus, Trash2 } from 'lucide-react';
import { InventoryIcon, InvoicesIcon, PaymentsIcon, ReturnsIcon } from '@/components/icons/duotone-icons';
import type { PartnerAgreementRecord, ProductRecord } from '@/db/schema';
import type { PartnerDetailView } from '@/modules/partners/application/partner-service';
import { formatWhatsappDisplay } from '@/modules/partners/domain/whatsapp';
import { formatPaymentMethod } from '@/modules/finance/domain/calculations';
import { formatBusinessDate } from '@/lib/date';
import { formatBps, formatIdr, formatQuantity } from '@/lib/money';
import { ConsignmentStatusBadge } from '@/components/consignments/consignment-status-badge';
import { InvoiceStatusBadge } from '@/components/finance/invoice-status-badge';
import { ReconciliationStatusBadge } from '@/components/reconciliations/reconciliation-status-badge';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { KpiCard } from '@/components/ui/kpi-card';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { Tabs } from '@/components/ui/tabs';
import { AgreementVersionDialog } from './agreement-version-dialog';
import { PartnerProductOverrideDialog } from './partner-product-override-dialog';

interface PartnerDetailClientProps {
  initialDetail: PartnerDetailView;
  activeProducts: ProductRecord[];
}

export function PartnerDetailClient({
  initialDetail,
  activeProducts,
}: PartnerDetailClientProps) {
  const [detail, setDetail] = React.useState<PartnerDetailView>(initialDetail);
  const [historyTab, setHistoryTab] = React.useState<
    'CONSIGNMENTS' | 'RECONCILIATIONS' | 'INVOICES' | 'PAYMENTS'
  >('CONSIGNMENTS');
  const [agreementOpen, setAgreementOpen] = React.useState(false);
  const [overrideOpen, setOverrideOpen] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{ tone: 'success' | 'danger'; message: string } | null>(null);

  async function refreshDetail() {
    const res = await fetch(`/api/partners/${detail.partner.id}`);
    if (res.ok) {
      const next = await res.json();
      setDetail(next);
    }
  }

  async function handleDeactivateOverride(id: string) {
    const res = await fetch(`/api/partner-products/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await refreshDetail();
      setFeedback({ tone: 'success', message: 'Ketentuan khusus produk dinonaktifkan.' });
    } else {
      setFeedback({ tone: 'danger', message: 'Gagal menonaktifkan ketentuan khusus produk.' });
    }
  }

  const historyColumns: TableColumn<PartnerAgreementRecord>[] = [
    {
      key: 'version',
      header: 'Versi',
      render: (row) => <span className="font-medium">v{row.versionNumber}</span>,
    },
    {
      key: 'effective',
      header: 'Masa Berlaku',
      render: (row) => (
        <span>
          {formatBusinessDate(row.effectiveFrom)}
          {row.effectiveUntil ? ` – ${formatBusinessDate(row.effectiveUntil)}` : ' – Seterusnya'}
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
      header: 'Tanggung Jawab Rusak / Hilang',
      render: (row) => (
        <div className="space-y-0.5 text-xs">
          <p>
            Rusak:{' '}
            {row.damageResponsibility === 'PARTNER'
              ? row.damageChargeValue != null
                ? `Mitra (${formatIdr(row.damageChargeValue)}/unit)`
                : 'Mitra (Sesuai Produk)'
              : 'Produsen'}
          </p>
          <p>
            Hilang:{' '}
            {row.lossResponsibility === 'PARTNER'
              ? row.lossChargeValue != null
                ? `Mitra (${formatIdr(row.lossChargeValue)}/unit)`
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

  const { partner, activeAgreement, agreementHistory, productOverrides } = detail;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/partners"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kembali ke Daftar Mitra</span>
          </Link>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl font-semibold text-[#0F172A]">{partner.name}</h1>
            <Badge tone={partner.isActive ? 'success' : 'neutral'}>
              {partner.isActive ? 'Aktif' : 'Nonaktif'}
            </Badge>
          </div>
          <p className="text-sm text-[#475569]">
            WhatsApp: <span className="tabular-nums font-medium">{formatWhatsappDisplay(partner.whatsappNumber)}</span>
            {partner.address ? ` · ${partner.address}` : ''}
          </p>
        </div>

        <Button
          variant="primary"
          disabled={!partner.isActive}
          onClick={() => setAgreementOpen(true)}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{activeAgreement ? 'Buat Versi Kesepakatan Baru' : 'Atur Kesepakatan'}</span>
        </Button>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Stok di Mitra"
          value={`${formatQuantity(detail.summary.partnerStockUnits)} unit`}
          icon={<InventoryIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="primary"
        />
        <KpiCard
          label="Dalam Transit Retur"
          value={`${formatQuantity(detail.summary.returnTransitUnits)} unit`}
          valueClassName="text-[#D97706]"
          icon={<ReturnsIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="warning"
        />
        <KpiCard
          label="Total Ditagihkan & Dibayar"
          value={formatIdr(detail.summary.totalPaidAmount)}
          valueClassName="text-[#16A34A]"
          icon={<PaymentsIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="success"
          footer={
            <p className="text-xs text-[#475569] tabular-nums">
              Ditagihkan: {formatIdr(detail.summary.totalBilledAmount)}
            </p>
          }
        />
        <KpiCard
          label="Sisa Tagihan (Outstanding)"
          value={formatIdr(detail.summary.totalOutstandingAmount)}
          valueClassName="text-[#DC2626]"
          icon={<InvoicesIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="danger"
          footer={
            <p className="text-xs text-[#475569]">
              {detail.summary.openInvoicesCount} tagihan terbuka
            </p>
          }
        />
      </div>

      <Card title="Kesepakatan Aktif">
        {!activeAgreement ? (
          <EmptyState
            icon={Handshake}
            title="Belum ada kesepakatan aktif"
            description="Atur kesepakatan kerja sama sebelum mencatat pengiriman barang konsinyasi ke toko mitra ini."
            action={
              partner.isActive ? (
                <Button variant="primary" onClick={() => setAgreementOpen(true)}>
                  Atur Kesepakatan Sekarang
                </Button>
              ) : undefined
            }
          />
        ) : (
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="text-xs font-medium text-[#475569]">Versi &amp; Berlaku</dt>
              <dd className="mt-1 text-sm font-semibold text-[#0F172A]">
                Versi {activeAgreement.versionNumber} ({formatBusinessDate(activeAgreement.effectiveFrom)})
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#475569]">Pola Pembayaran</dt>
              <dd className="mt-1 text-sm font-semibold text-[#0F172A]">
                {activeAgreement.paymentMode === 'COMBINED'
                  ? 'Gabungan Beberapa Rekonsiliasi'
                  : 'Per Rekonsiliasi'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#475569]">Barang Rusak</dt>
              <dd className="mt-1 text-sm font-semibold text-[#0F172A]">
                {activeAgreement.damageResponsibility === 'PARTNER'
                  ? activeAgreement.damageChargeValue != null
                    ? `Mitra · ${formatIdr(activeAgreement.damageChargeValue)}/unit`
                    : 'Mitra · Sesuai Produk'
                  : 'Ditanggung Produsen'}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-medium text-[#475569]">Barang Hilang</dt>
              <dd className="mt-1 text-sm font-semibold text-[#0F172A]">
                {activeAgreement.lossResponsibility === 'PARTNER'
                  ? activeAgreement.lossChargeValue != null
                    ? `Mitra · ${formatIdr(activeAgreement.lossChargeValue)}/unit`
                    : 'Mitra · Sesuai Produk'
                  : 'Ditanggung Produsen'}
              </dd>
            </div>
            {activeAgreement.returnTerms && (
              <div className="sm:col-span-2 lg:col-span-4">
                <dt className="text-xs font-medium text-[#475569]">Ketentuan Retur</dt>
                <dd className="mt-1 text-sm text-[#0F172A]">{activeAgreement.returnTerms}</dd>
              </div>
            )}
          </dl>
        )}
      </Card>

      <Card
        title="Ketentuan Khusus Produk per Mitra"
        description="Opsional — menimpa harga jual, komisi, atau tanggungan default hanya untuk toko mitra ini."
        actions={
          activeProducts.length > 0 ? (
            <Button variant="secondary" size="sm" onClick={() => setOverrideOpen(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Atur Ketentuan Produk</span>
            </Button>
          ) : undefined
        }
      >
        {productOverrides.length === 0 ? (
          <p className="text-sm text-[#475569]">
            Belum ada ketentuan khusus. Seluruh produk menggunakan harga jual &amp; komisi default.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {productOverrides.map((ov) => (
              <div key={ov.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium text-[#0F172A]">{ov.productName}</p>
                  <p className="text-xs text-[#475569] tabular-nums">
                    Harga:{' '}
                    {ov.sellingPrice != null
                      ? formatIdr(ov.sellingPrice)
                      : `Default (${formatIdr(ov.defaultSellingPrice)})`}{' '}
                    · Komisi:{' '}
                    {ov.commissionBps != null
                      ? formatBps(ov.commissionBps)
                      : `Default (${formatBps(ov.defaultCommissionBps)})`}
                    {ov.damageChargeValue != null
                      ? ` · Rusak: ${formatIdr(ov.damageChargeValue)}`
                      : ov.defaultDamageCharge != null
                        ? ` · Rusak: Default (${formatIdr(ov.defaultDamageCharge)})`
                        : ''}
                    {ov.lossChargeValue != null
                      ? ` · Hilang: ${formatIdr(ov.lossChargeValue)}`
                      : ov.defaultLossCharge != null
                        ? ` · Hilang: Default (${formatIdr(ov.defaultLossCharge)})`
                        : ''}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeactivateOverride(ov.id)}
                  className="text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Nonaktifkan</span>
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Riwayat Transaksi Mitra">
        <div className="mb-4">
          <Tabs
            ariaLabel="Jenis riwayat transaksi mitra"
            value={historyTab}
            onChange={(next) =>
              setHistoryTab(next as 'CONSIGNMENTS' | 'RECONCILIATIONS' | 'INVOICES' | 'PAYMENTS')
            }
            items={[
              { key: 'CONSIGNMENTS', label: 'Penitipan', count: detail.recentConsignments.length },
              {
                key: 'RECONCILIATIONS',
                label: 'Rekonsiliasi',
                count: detail.recentReconciliations.length,
              },
              { key: 'INVOICES', label: 'Tagihan', count: detail.recentInvoices.length },
              { key: 'PAYMENTS', label: 'Pembayaran', count: detail.recentPayments.length },
            ]}
          />
        </div>

        {historyTab === 'CONSIGNMENTS' &&
          (detail.recentConsignments.length === 0 ? (
            <p className="text-sm text-[#475569]">Belum ada transaksi penitipan untuk mitra ini.</p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-sm">
              {detail.recentConsignments.map((c) => (
                <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <Link
                      href={`/consignments/${c.id}`}
                      className="font-medium text-[#0D9488] hover:underline"
                    >
                      {c.referenceNumber ?? 'Draft Penitipan'}
                    </Link>
                    <p className="text-xs text-[#475569]">
                      {formatBusinessDate(c.consignmentDate)}
                    </p>
                  </div>
                  <ConsignmentStatusBadge status={c.status} />
                </li>
              ))}
            </ul>
          ))}

        {historyTab === 'RECONCILIATIONS' &&
          (detail.recentReconciliations.length === 0 ? (
            <p className="text-sm text-[#475569]">Belum ada rekonsiliasi untuk mitra ini.</p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-sm">
              {detail.recentReconciliations.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <Link
                      href={`/reconciliations/${r.id}`}
                      className="font-medium text-[#0D9488] hover:underline"
                    >
                      {r.referenceNumber ?? 'Draft Rekonsiliasi'}
                    </Link>
                    <p className="text-xs text-[#475569]">
                      {formatBusinessDate(r.periodStart)} – {formatBusinessDate(r.periodEnd)}
                    </p>
                  </div>
                  <ReconciliationStatusBadge status={r.status} />
                </li>
              ))}
            </ul>
          ))}

        {historyTab === 'INVOICES' &&
          (detail.recentInvoices.length === 0 ? (
            <p className="text-sm text-[#475569]">Belum ada tagihan terbit untuk mitra ini.</p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-sm">
              {detail.recentInvoices.map((inv) => (
                <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="font-medium text-[#0D9488] hover:underline"
                    >
                      {inv.invoiceNumber ?? inv.id}
                    </Link>
                    <p className="text-xs text-[#475569]">
                      {formatBusinessDate(inv.issueDate)} · Total {formatIdr(inv.totalAmount)}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-xs font-semibold text-[#D97706]">
                      Sisa: {formatIdr(inv.outstandingAmount)}
                    </p>
                    <InvoiceStatusBadge status={inv.status} />
                  </div>
                </li>
              ))}
            </ul>
          ))}

        {historyTab === 'PAYMENTS' &&
          (detail.recentPayments.length === 0 ? (
            <p className="text-sm text-[#475569]">Belum ada pembayaran tercatat dari mitra ini.</p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-sm">
              {detail.recentPayments.map((pay) => (
                <li key={pay.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium text-[#0F172A]">{pay.paymentNumber}</p>
                    <p className="text-xs text-[#475569]">
                      {formatBusinessDate(pay.paymentDate)} ({formatPaymentMethod(pay.paymentMethod)})
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-[#16A34A]">{formatIdr(pay.amount)}</p>
                    <Badge tone={pay.status === 'RECORDED' ? 'success' : 'danger'} showIcon={false}>
                      {pay.status === 'RECORDED' ? 'Tercatat' : 'Dibalikkan'}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          ))}
      </Card>

      <Card title="Riwayat Versi Kesepakatan">
        {agreementHistory.length === 0 ? (
          <p className="text-sm text-[#475569]">Belum ada riwayat kesepakatan.</p>
        ) : (
          <DataTable columns={historyColumns} rows={agreementHistory} rowKey={(r) => r.id} />
        )}
      </Card>

      <AgreementVersionDialog
        open={agreementOpen}
        onClose={() => setAgreementOpen(false)}
        partners={[{ id: partner.id, name: partner.name }]}
        fixedPartnerId={partner.id}
        latestAgreement={activeAgreement}
        onSuccess={async () => {
          await refreshDetail();
          setFeedback({ tone: 'success', message: 'Versi kesepakatan baru berhasil disimpan.' });
        }}
      />

      <PartnerProductOverrideDialog
        open={overrideOpen}
        onClose={() => setOverrideOpen(false)}
        partners={[{ id: partner.id, name: partner.name }]}
        fixedPartnerId={partner.id}
        products={activeProducts}
        onSuccess={async () => {
          await refreshDetail();
          setFeedback({ tone: 'success', message: 'Ketentuan khusus produk berhasil disimpan.' });
        }}
      />
    </div>
  );
}
