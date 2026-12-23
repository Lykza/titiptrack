'use client';

import * as React from 'react';
import Link from 'next/link';
import { BarChart3, Download, Filter, RotateCcw } from 'lucide-react';
import {
  AlertCircleIcon,
  CheckCircleIcon,
  ReceiptIcon,
  TrendingUpIcon,
} from '@/components/icons/duotone-icons';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { KpiCard } from '@/components/ui/kpi-card';
import { Select } from '@/components/ui/select';
import { DataTable, type TableColumn } from '@/components/ui/table';
import { formatIdr, formatQuantity } from '@/lib/money';
import type {
  OperationalFinancialReport,
  PartnerReportRow,
  ProductReportRow,
} from '@/modules/reporting/application/reporting-service';
import { buildOperationalReportCsv } from '@/modules/reporting/domain/csv-export';

interface ReportPartnerOption {
  id: string;
  name: string;
}

interface ReportsViewProps {
  initialReport: OperationalFinancialReport;
  partners: ReportPartnerOption[];
}

export function ReportsView({ initialReport, partners }: ReportsViewProps) {
  const [report, setReport] = React.useState<OperationalFinancialReport>(initialReport);
  const [partnerId, setPartnerId] = React.useState('ALL');
  const [dateFrom, setDateFrom] = React.useState('');
  const [dateTo, setDateTo] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function fetchReport(nextPartner: string, nextFrom: string, nextTo: string) {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (nextPartner !== 'ALL') params.set('partnerId', nextPartner);
      if (nextFrom) params.set('dateFrom', nextFrom);
      if (nextTo) params.set('dateTo', nextTo);

      const res = await fetch(`/api/reports?${params.toString()}`);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error?.message || 'Gagal memuat laporan.');
        return;
      }
      setReport((data?.report ?? data) as OperationalFinancialReport);
    } catch {
      setError('Koneksi gagal saat memuat laporan.');
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setPartnerId('ALL');
    setDateFrom('');
    setDateTo('');
    void fetchReport('ALL', '', '');
  }

  function handleExportCsv() {
    const csv = buildOperationalReportCsv(report);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'laporan-titiptrack.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const partnerColumns: TableColumn<PartnerReportRow>[] = [
    {
      key: 'partner',
      header: 'Toko Mitra',
      render: (r) => (
        <Link href={`/partners/${r.partnerId}`} className="font-medium text-[#0D9488] hover:underline">
          {r.partnerName}
        </Link>
      ),
    },
    {
      key: 'consigned',
      header: 'Dititipkan',
      align: 'right',
      render: (r) => formatQuantity(r.consignedUnits),
    },
    {
      key: 'sold',
      header: 'Terjual',
      align: 'right',
      render: (r) => formatQuantity(r.soldUnits),
    },
    {
      key: 'gross',
      header: 'Penjualan Kotor',
      align: 'right',
      render: (r) => formatIdr(r.grossSales),
    },
    {
      key: 'commission',
      header: 'Komisi',
      align: 'right',
      render: (r) => formatIdr(r.commissionTotal),
    },
    {
      key: 'charges',
      header: 'Tanggungan',
      align: 'right',
      render: (r) => formatIdr(r.damageLossCharges),
    },
    {
      key: 'billed',
      header: 'Ditagihkan',
      align: 'right',
      render: (r) => formatIdr(r.billedTotal),
    },
    {
      key: 'paid',
      header: 'Dibayar',
      align: 'right',
      render: (r) => <span className="text-[#16A34A]">{formatIdr(r.paymentsReceived)}</span>,
    },
    {
      key: 'outstanding',
      header: 'Outstanding',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-[#D97706]">{formatIdr(r.outstandingTotal)}</span>
      ),
    },
    {
      key: 'stock',
      header: 'Stok Mitra',
      align: 'right',
      render: (r) => (
        <span className="font-semibold text-[#0F172A]">
          {formatQuantity(r.currentPartnerStock)}
        </span>
      ),
    },
  ];

  const productColumns: TableColumn<ProductReportRow>[] = [
    {
      key: 'product',
      header: 'Produk',
      render: (r) => (
        <div>
          <p className="font-medium text-[#0F172A]">{r.productName}</p>
          <p className="text-xs text-[#475569]">
            {r.productSku ? `SKU ${r.productSku} · ` : ''}
            {r.productUnit}
          </p>
        </div>
      ),
    },
    {
      key: 'consigned',
      header: 'Dititipkan',
      align: 'right',
      render: (r) => formatQuantity(r.consignedUnits),
    },
    {
      key: 'sold',
      header: 'Terjual',
      align: 'right',
      render: (r) => <span className="font-semibold">{formatQuantity(r.soldUnits)}</span>,
    },
    {
      key: 'issues',
      header: 'Retur / Rsk / Hlg',
      align: 'right',
      render: (r) =>
        `${formatQuantity(r.returnedUnits)} / ${formatQuantity(r.damagedUnits)} / ${formatQuantity(r.lostUnits)}`,
    },
    {
      key: 'gross',
      header: 'Penjualan Kotor',
      align: 'right',
      render: (r) => formatIdr(r.grossSales),
    },
    {
      key: 'commission',
      header: 'Komisi',
      align: 'right',
      render: (r) => formatIdr(r.commissionTotal),
    },
    {
      key: 'net',
      header: 'Penjualan Bersih',
      align: 'right',
      render: (r) => <span className="font-semibold">{formatIdr(r.netSales)}</span>,
    },
    {
      key: 'stock',
      header: 'Stok Mitra Saat Ini',
      align: 'right',
      render: (r) => formatQuantity(r.currentPartnerStock),
    },
  ];

  const { summary, byPartner, byProduct } = report;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-semibold text-[#0F172A]">Laporan Operasional &amp; Keuangan</h1>
        <Button type="button" variant="secondary" onClick={handleExportCsv} disabled={loading}>
          <Download className="h-4 w-4" />
          Export CSV
        </Button>
      </div>

      <Card>
        {error && (
          <Alert tone="danger" className="mb-4">
            {error}
          </Alert>
        )}
        <div className="grid gap-3 md:grid-cols-4 md:items-end">
          <Select
            label="Toko Mitra"
            value={partnerId}
            onChange={(e) => setPartnerId(e.target.value)}
            options={[
              { value: 'ALL', label: 'Semua Toko Mitra' },
              ...partners.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <Input
            label="Dari Tanggal"
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
          />
          <Input
            label="Sampai Tanggal"
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
          />
          <div className="flex gap-2">
            <Button
              loading={loading}
              onClick={() => fetchReport(partnerId, dateFrom, dateTo)}
              className="flex-1"
            >
              <Filter className="h-4 w-4" aria-hidden="true" />
              <span>Terapkan</span>
            </Button>
            <Button variant="secondary" onClick={handleReset} disabled={loading} aria-label="Reset filter">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Penjualan Kotor"
          value={formatIdr(summary.grossSales)}
          icon={<TrendingUpIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="primary"
          footer={
            <p className="text-xs text-[#475569]">
              {formatQuantity(summary.soldUnits)} unit terjual · Komisi {formatIdr(summary.commissionTotal)}
            </p>
          }
        />
        <KpiCard
          label="Penjualan Bersih + Tanggungan"
          value={formatIdr(summary.netSales + summary.damageLossCharges)}
          icon={<ReceiptIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="neutral"
          footer={
            <p className="text-xs text-[#475569]">
              Bersih {formatIdr(summary.netSales)} · Tanggungan {formatIdr(summary.damageLossCharges)}
            </p>
          }
        />
        <KpiCard
          label="Ditagihkan &amp; Dibayar"
          value={formatIdr(summary.paymentsReceived)}
          valueClassName="text-[#16A34A]"
          icon={<CheckCircleIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="success"
          footer={
            <p className="text-xs text-[#475569]">
              Total ditagihkan: {formatIdr(summary.billedTotal)}
            </p>
          }
        />
        <KpiCard
          label="Sisa Tagihan (Outstanding)"
          value={formatIdr(summary.outstandingTotal)}
          valueClassName="text-[#D97706]"
          icon={<AlertCircleIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="warning"
          footer={
            <p className="text-xs text-[#475569]">
              Stok mitra saat ini: {formatQuantity(summary.currentPartnerStock)} unit
            </p>
          }
        />
      </div>

      <Card title="Ringkasan Kuantitas Operasional">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6 tabular-nums">
          <div>
            <p className="text-xs text-[#475569]">Dititipkan</p>
            <p className="text-lg font-semibold text-[#0F172A]">
              {formatQuantity(summary.consignedUnits)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#475569]">Terjual</p>
            <p className="text-lg font-semibold text-[#16A34A]">
              {formatQuantity(summary.soldUnits)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#475569]">Retur Rekonsiliasi</p>
            <p className="text-lg font-semibold text-[#0F172A]">
              {formatQuantity(summary.returnedUnits)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#475569]">Retur Diterima Produsen</p>
            <p className="text-lg font-semibold text-[#0D9488]">
              {formatQuantity(summary.returnsReceivedUnits)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#475569]">Rusak / Hilang</p>
            <p className="text-lg font-semibold text-[#DC2626]">
              {formatQuantity(summary.damagedUnits)} / {formatQuantity(summary.lostUnits)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#475569]">Transit Retur Saat Ini</p>
            <p className="text-lg font-semibold text-[#D97706]">
              {formatQuantity(summary.currentReturnTransitStock)}
            </p>
          </div>
        </div>
      </Card>

      <Card title="Rincian Per Toko Mitra">
        {byPartner.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="Belum ada data pada filter ini"
            description="Ubah rentang tanggal atau pilih toko mitra lain untuk melihat rincian transaksi."
          />
        ) : (
          <DataTable
            columns={partnerColumns}
            rows={byPartner}
            rowKey={(r) => r.partnerId}
            mobileSummary={(r) => (
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#0F172A]">{r.partnerName}</span>
                  <span className="text-xs text-[#475569] tabular-nums">
                    Stok: {formatQuantity(r.currentPartnerStock)}
                  </span>
                </div>
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="text-[#475569]">
                    Terjual {formatQuantity(r.soldUnits)} · Ditagihkan {formatIdr(r.billedTotal)}
                  </span>
                  <span className="font-semibold text-[#D97706]">
                    Sisa {formatIdr(r.outstandingTotal)}
                  </span>
                </div>
              </div>
            )}
          />
        )}
      </Card>

      <Card title="Rincian Per Produk">
        {byProduct.length === 0 ? (
          <EmptyState
            icon={BarChart3}
            title="Belum ada pergerakan produk"
            description="Data per produk akan muncul setelah penitipan atau rekonsiliasi final tercatat."
          />
        ) : (
          <DataTable
            columns={productColumns}
            rows={byProduct}
            rowKey={(r) => r.productId}
            mobileSummary={(r) => (
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="font-semibold text-[#0F172A]">{r.productName}</span>
                  <span className="text-xs text-[#475569] tabular-nums">
                    Terjual: {formatQuantity(r.soldUnits)} {r.productUnit}
                  </span>
                </div>
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="text-[#475569]">Kotor: {formatIdr(r.grossSales)}</span>
                  <span className="font-semibold text-[#0F172A]">
                    Bersih: {formatIdr(r.netSales)}
                  </span>
                </div>
              </div>
            )}
          />
        )}
      </Card>
    </div>
  );
}
