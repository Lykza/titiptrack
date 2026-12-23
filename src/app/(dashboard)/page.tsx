import type { Metadata } from 'next';
import Link from 'next/link';
import { Activity } from 'lucide-react';
import {
  InventoryIcon,
  PaymentsIcon,
  ReconciliationsIcon,
  ReturnsIcon,
} from '@/components/icons/duotone-icons';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { KpiCard } from '@/components/ui/kpi-card';
import { formatBusinessDate, formatBusinessDateTime } from '@/lib/date';
import { formatIdr, formatQuantity } from '@/lib/money';
import {
  formatAuditAction,
  formatAuditEntityType,
} from '@/modules/audit/domain/format-audit';
import { formatPaymentMethod } from '@/modules/finance/domain/calculations';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getDashboardSummary } from '@/modules/reporting/application/reporting-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Dashboard' };

export default async function DashboardHomePage() {
  const { db, workspaceId } = await requirePageAdmin();
  const summary = await getDashboardSummary(db, workspaceId);
  const { kpis, unpaidInvoices, pendingReturns, recentPayments, recentActivities } = summary;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#0F172A]">Dashboard Operasional</h1>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Stok di Toko Mitra"
          value={`${formatQuantity(kpis.totalPartnerStockUnits)} unit`}
          icon={<InventoryIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="primary"
        />

        <KpiCard
          label="Dalam Transit Retur"
          value={`${formatQuantity(kpis.totalReturnTransitUnits)} unit`}
          valueClassName="text-[#D97706]"
          icon={<ReturnsIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="warning"
          footer={
            <p className="text-xs text-[#475569] tabular-nums">
              {kpis.pendingReturnsCount} retur menunggu diterima
            </p>
          }
        />

        <KpiCard
          label="Rekonsiliasi Siap Tagih"
          value={`${formatQuantity(kpis.unbilledFinalReconciliationsCount)} rekonsiliasi`}
          icon={<ReconciliationsIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="success"
          footer={
            <p className="text-xs text-[#475569] tabular-nums">
              Nilai: {formatIdr(kpis.unbilledObligationTotal)}
            </p>
          }
        />

        <KpiCard
          label="Sisa Tagihan Belum Lunas"
          value={formatIdr(kpis.totalOutstandingAmount)}
          valueClassName="text-[#DC2626]"
          icon={<PaymentsIcon className="h-5 w-5" aria-hidden="true" />}
          iconTone="danger"
          footer={
            <p className="text-xs text-[#475569] tabular-nums">
              {kpis.outstandingInvoicesCount} tagihan terbuka
            </p>
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Tagihan Belum Lunas"
          description="Prioritas penagihan dan pencatatan pembayaran mitra."
          actions={
            <Link href="/invoices" className="text-xs font-medium text-[#0D9488] hover:underline">
              Semua Tagihan
            </Link>
          }
        >
          {unpaidInvoices.length === 0 ? (
            <p className="text-sm text-[#475569]">Tidak ada tagihan belum lunas saat ini.</p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-sm">
              {unpaidInvoices.map((inv) => (
                <li
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <Link
                      href={`/invoices/${inv.id}`}
                      className="font-medium text-[#0D9488] hover:underline"
                    >
                      {inv.invoiceNumber ?? inv.id}
                    </Link>
                    <p className="text-xs text-[#475569]">
                      {inv.partnerName} · Terbit {formatBusinessDate(inv.issueDate)}
                      {inv.dueDate ? ` · JT ${formatBusinessDate(inv.dueDate)}` : ''}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="font-semibold text-[#0F172A]">
                      {formatIdr(inv.outstandingAmount)}
                    </p>
                    <Badge tone={inv.status === 'PARTIALLY_PAID' ? 'warning' : 'info'} showIcon={false}>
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
            <Link href="/returns" className="text-xs font-medium text-[#0D9488] hover:underline">
              Kelola Retur
            </Link>
          }
        >
          <div className="mb-3 flex flex-wrap gap-2">
            <Link href="/consignments">
              <Badge tone={kpis.draftConsignmentsCount > 0 ? 'warning' : 'neutral'} showIcon={false}>
                Draft Penitipan: {kpis.draftConsignmentsCount}
              </Badge>
            </Link>
            <Link href="/reconciliations">
              <Badge
                tone={kpis.draftReconciliationsCount > 0 ? 'warning' : 'neutral'}
                showIcon={false}
              >
                Draft Rekonsiliasi: {kpis.draftReconciliationsCount}
              </Badge>
            </Link>
          </div>

          {pendingReturns.length === 0 ? (
            <p className="text-sm text-[#475569]">
              Tidak ada barang retur dalam status Transit Retur.
            </p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-sm">
              {pendingReturns.map((ret) => (
                <li
                  key={ret.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <p className="font-medium text-[#0F172A]">
                      {ret.productName} ({formatQuantity(ret.quantity)} {ret.productUnit})
                    </p>
                    <p className="text-xs text-[#475569]">
                      {ret.partnerName} · {ret.condition}
                    </p>
                  </div>
                  <Badge tone="warning" showIcon={false}>
                    Transit Retur
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card
          title="Pembayaran Terbaru"
          actions={
            <Link href="/payments" className="text-xs font-medium text-[#0D9488] hover:underline">
              Semua Pembayaran
            </Link>
          }
        >
          {recentPayments.length === 0 ? (
            <p className="text-sm text-[#475569]">Belum ada pembayaran yang dicatat.</p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-sm">
              {recentPayments.map((pay) => (
                <li
                  key={pay.id}
                  className="flex items-center justify-between gap-2 py-2.5"
                >
                  <div>
                    <p className="font-medium text-[#0F172A]">{pay.paymentNumber}</p>
                    <p className="text-xs text-[#475569]">
                      {pay.partnerName} · {formatBusinessDate(pay.paymentDate)} ({formatPaymentMethod(pay.paymentMethod)})
                    </p>
                  </div>
                  <span className="font-semibold text-[#16A34A] tabular-nums">
                    {formatIdr(pay.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title="Aktivitas Audit Terbaru"
          actions={
            <Activity className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
          }
        >
          {recentActivities.length === 0 ? (
            <p className="text-sm text-[#475569]">Belum ada aktivitas tercatat.</p>
          ) : (
            <ul className="divide-y divide-[#E2E8F0] text-xs">
              {recentActivities.map((act) => {
                const actionLabel = formatAuditAction(act.action);
                const entityLabel = formatAuditEntityType(act.entityType);
                return (
                  <li
                    key={act.id}
                    className="flex items-start justify-between gap-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-[#0F172A]" title={actionLabel}>
                        {actionLabel}
                      </p>
                      <p className="truncate text-[#475569]">
                        {entityLabel}
                        {act.userName ? ` · oleh ${act.userName}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-[#94A3B8] whitespace-nowrap">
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
