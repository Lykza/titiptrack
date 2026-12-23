import type { Metadata } from 'next';
import Link from 'next/link';
import {
  Activity,
  CheckCircle2,
  PackagePlus,
  Plus,
  Receipt,
  Store,
  Wallet,
} from 'lucide-react';
import {
  MonthlyCashflowChart,
  TopPartnersStockCard,
} from '@/components/dashboard/dashboard-charts';
import {
  InventoryIcon,
  PaymentsIcon,
  ReconciliationsIcon,
  ReturnsIcon,
} from '@/components/icons/duotone-icons';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { KpiCard } from '@/components/ui/kpi-card';
import { formatBusinessDate, formatBusinessDateTime, todayBusinessDate } from '@/lib/date';
import { formatIdr, formatQuantity } from '@/lib/money';
import {
  formatAuditAction,
  formatAuditEntityType,
} from '@/modules/audit/domain/format-audit';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { formatPaymentMethod } from '@/modules/finance/domain/calculations';
import { getDashboardSummary } from '@/modules/reporting/application/reporting-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Dashboard' };

export default async function DashboardHomePage() {
  const { db, user, workspaceId } = await requirePageAdmin();
  const summary = await getDashboardSummary(db, workspaceId);
  const {
    kpis,
    monthlyTrend,
    topPartners,
    unpaidInvoices,
    pendingReturns,
    recentPayments,
    recentActivities,
  } = summary;

  const needsOnboarding = kpis.activeProductsCount === 0 || kpis.activePartnersCount === 0;
  const todayLabel = formatBusinessDate(todayBusinessDate());

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#4E6B6E]">
            Halo, {user.name} · {todayLabel}
          </p>
          <h1 className="font-display mt-0.5 text-xl font-bold text-[#0F292E] lg:text-2xl">
            Dashboard Operasional
          </h1>
        </div>

        <Link
          href="/consignments"
          className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-[#0D9488] px-4 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(13,148,136,0.22)] transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2 focus-visible:ring-offset-[#EDF6F5]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Catat Penitipan
        </Link>
      </div>

      {/* Getting-started strip for brand-new workspaces */}
      {needsOnboarding && (
        <section
          aria-label="Langkah awal menyiapkan usaha"
          className="rounded-2xl border border-[#99F6E4] bg-[#E6F7F4] p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0F292E]">
                Mulai siapkan data titip jual Anda
              </h2>
              <p className="mt-0.5 text-xs text-[#4E6B6E]">
                Tambahkan minimal satu produk dan satu toko mitra agar transaksi penitipan dapat
                dicatat.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/products"
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] ${
                  kpis.activeProductsCount > 0
                    ? 'border border-[#99F6E4] bg-white text-[#15803D]'
                    : 'bg-[#0D9488] text-white hover:bg-[#0F766E]'
                }`}
              >
                {kpis.activeProductsCount > 0 ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                1. Produk ({kpis.activeProductsCount})
              </Link>
              <Link
                href="/partners"
                className={`inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] ${
                  kpis.activePartnersCount > 0
                    ? 'border border-[#99F6E4] bg-white text-[#15803D]'
                    : 'bg-white text-[#0F292E] ring-1 ring-[#D7E8E5] hover:bg-[#F6FBFA]'
                }`}
              >
                {kpis.activePartnersCount > 0 ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Store className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                2. Toko Mitra ({kpis.activePartnersCount})
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 4 balanced KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Stok di Toko Mitra"
          value={formatQuantity(kpis.totalPartnerStockUnits)}
          icon={<InventoryIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="primary"
          footer={
            <p className="text-xs text-[#4E6B6E] tabular-nums">
              Unit di {kpis.activePartnersCount} toko · {kpis.activeProductsCount} produk aktif
            </p>
          }
        />

        <KpiCard
          label="Dalam Transit Retur"
          value={formatQuantity(kpis.totalReturnTransitUnits)}
          valueClassName={kpis.totalReturnTransitUnits > 0 ? 'text-[#B45309]' : 'text-[#0F292E]'}
          icon={<ReturnsIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="warning"
          footer={
            <p className="text-xs text-[#4E6B6E] tabular-nums">
              Unit · {kpis.pendingReturnsCount} retur menunggu diterima
            </p>
          }
        />

        <KpiCard
          label="Rekonsiliasi Siap Tagih"
          value={formatQuantity(kpis.unbilledFinalReconciliationsCount)}
          icon={<ReconciliationsIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="success"
          footer={
            <p className="text-xs text-[#4E6B6E] tabular-nums">
              Rekonsiliasi · {formatIdr(kpis.unbilledObligationTotal)}
            </p>
          }
        />

        <KpiCard
          label="Tagihan Belum Lunas"
          value={formatIdr(kpis.totalOutstandingAmount)}
          valueClassName={kpis.totalOutstandingAmount > 0 ? 'text-[#B91C1C]' : 'text-[#0F292E]'}
          icon={<PaymentsIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="danger"
          footer={
            <p className="text-xs text-[#4E6B6E] tabular-nums">
              {kpis.outstandingInvoicesCount} tagihan terbuka
            </p>
          }
        />
      </div>

      {/* Analytics centerpiece: 6-month trend + Top 5 partner distribution */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <MonthlyCashflowChart data={monthlyTrend} />
        </div>
        <div className="lg:col-span-5">
          <TopPartnersStockCard partners={topPartners} />
        </div>
      </div>

      {/* Actionable queues */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Tagihan Belum Lunas"
          description="Prioritas penagihan dan pencatatan pembayaran mitra."
          actions={
            <Link
              href="/invoices"
              className="cursor-pointer rounded-md text-xs font-medium text-[#0D9488] hover:text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
            >
              Semua Tagihan
            </Link>
          }
          className="h-full"
        >
          {unpaidInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D7E8E5] bg-[#F6FBFA] px-4 py-8 text-center">
              <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
                <Receipt className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium text-[#0F292E]">
                Tidak ada tagihan belum lunas
              </p>
              <p className="mt-0.5 text-xs text-[#4E6B6E]">
                Semua tagihan aktif sudah lunas atau belum diterbitkan.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E2EEEC] text-sm">
              {unpaidInvoices.map((inv) => (
                <li
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="cursor-pointer font-semibold text-[#0D9488] hover:text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
                    >
                      {inv.invoiceNumber ?? inv.id}
                    </Link>
                    <p className="truncate text-xs text-[#4E6B6E]">
                      {inv.partnerName} · Terbit {formatBusinessDate(inv.issueDate)}
                      {inv.dueDate ? ` · JT ${formatBusinessDate(inv.dueDate)}` : ''}
                    </p>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-semibold text-[#0F292E]">
                      {formatIdr(inv.outstandingAmount)}
                    </p>
                    <Badge
                      tone={inv.status === 'PARTIALLY_PAID' ? 'warning' : 'info'}
                      showIcon={false}
                      className="mt-0.5"
                    >
                      {inv.status === 'PARTIALLY_PAID' ? 'Sebagian' : 'Belum Dibayar'}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Tindak Lanjut Operasional"
          description="Retur dalam transit dan dokumen draft yang belum diselesaikan."
          actions={
            <Link
              href="/returns"
              className="cursor-pointer rounded-md text-xs font-medium text-[#0D9488] hover:text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
            >
              Kelola Retur
            </Link>
          }
          className="h-full"
        >
          <div className="mb-4 flex flex-wrap gap-2">
            <Link
              href="/consignments"
              className="cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
            >
              <Badge tone={kpis.draftConsignmentsCount > 0 ? 'warning' : 'neutral'} showIcon={false}>
                Draft Penitipan: {kpis.draftConsignmentsCount}
              </Badge>
            </Link>
            <Link
              href="/reconciliations"
              className="cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
            >
              <Badge
                tone={kpis.draftReconciliationsCount > 0 ? 'warning' : 'neutral'}
                showIcon={false}
              >
                Draft Rekonsiliasi: {kpis.draftReconciliationsCount}
              </Badge>
            </Link>
          </div>

          {pendingReturns.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D7E8E5] bg-[#F6FBFA] px-4 py-7 text-center">
              <p className="text-sm font-medium text-[#0F292E]">
                Tidak ada retur dalam transit
              </p>
              <p className="mt-0.5 text-xs text-[#4E6B6E]">
                Seluruh barang retur sudah diterima atau belum ada laporan retur.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E2EEEC] text-sm">
              {pendingReturns.map((ret) => (
                <li
                  key={ret.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#0F292E]">
                      {ret.productName}{' '}
                      <span className="font-normal text-[#4E6B6E] tabular-nums">
                        ({formatQuantity(ret.quantity)} {ret.productUnit})
                      </span>
                    </p>
                    <p className="truncate text-xs text-[#4E6B6E]">
                      {ret.partnerName} · {ret.condition}
                    </p>
                  </div>
                  <Badge tone="warning" showIcon={false} className="shrink-0">
                    Transit Retur
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Recent payments + Audit feed */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Pembayaran Terbaru"
          actions={
            <Link
              href="/payments"
              className="cursor-pointer rounded-md text-xs font-medium text-[#0D9488] hover:text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
            >
              Semua Pembayaran
            </Link>
          }
          className="h-full"
        >
          {recentPayments.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D7E8E5] bg-[#F6FBFA] px-4 py-8 text-center">
              <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#E6F7F4] text-[#0D9488]">
                <Wallet className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium text-[#0F292E]">Belum ada pembayaran tercatat</p>
              <p className="mt-0.5 text-xs text-[#4E6B6E]">
                Pembayaran mitra yang sudah dicatat akan muncul di sini.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#E2EEEC] text-sm">
              {recentPayments.map((pay) => (
                <li
                  key={pay.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F292E]">{pay.paymentNumber}</p>
                    <p className="truncate text-xs text-[#4E6B6E]">
                      {pay.partnerName} · {formatBusinessDate(pay.paymentDate)} (
                      {formatPaymentMethod(pay.paymentMethod)})
                    </p>
                  </div>
                  <span className="shrink-0 font-semibold text-[#15803D] tabular-nums">
                    {formatIdr(pay.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Aktivitas Audit Terbaru"
          actions={<Activity className="h-4 w-4 text-[#82A0A3]" aria-hidden="true" />}
          className="h-full"
        >
          {recentActivities.length === 0 ? (
            <p className="text-sm text-[#4E6B6E]">Belum ada aktivitas tercatat.</p>
          ) : (
            <ul className="divide-y divide-[#E2EEEC] text-xs">
              {recentActivities.map((act) => {
                const actionLabel = formatAuditAction(act.action);
                const entityLabel = formatAuditEntityType(act.entityType);
                return (
                  <li
                    key={act.id}
                    className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <span
                        className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#0D9488]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-[#0F292E]" title={actionLabel}>
                          {actionLabel}
                        </p>
                        <p className="truncate text-[#4E6B6E]">
                          {entityLabel}
                          {act.userName ? ` · oleh ${act.userName}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-[#82A0A3] tabular-nums">
                      {formatBusinessDateTime(act.createdAt)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
