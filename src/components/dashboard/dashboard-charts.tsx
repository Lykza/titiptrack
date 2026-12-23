'use client';

import * as React from 'react';
import Link from 'next/link';
import { BarChart3, Store } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { formatIdr, formatQuantity } from '@/lib/money';
import type {
  DashboardMonthlyPoint,
  DashboardTopPartner,
} from '@/modules/reporting/application/reporting-service';

function formatCompactIdr(value: number): string {
  if (value === 0) return 'Rp0';
  if (value >= 1_000_000_000) {
    return `Rp${(value / 1_000_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} M`;
  }
  if (value >= 1_000_000) {
    return `Rp${(value / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 1 })} jt`;
  }
  if (value >= 1_000) {
    return `Rp${Math.round(value / 1_000).toLocaleString('id-ID')} rb`;
  }
  return `Rp${value.toLocaleString('id-ID')}`;
}

export function MonthlyCashflowChart({ data }: { data: DashboardMonthlyPoint[] }) {
  const [activeMonth, setActiveMonth] = React.useState<string | null>(null);

  const totalNetSales = data.reduce((sum, p) => sum + p.netSales, 0);
  const totalPayments = data.reduce((sum, p) => sum + p.paymentsReceived, 0);
  const hasData = totalNetSales > 0 || totalPayments > 0;
  const maxValue = Math.max(
    1,
    ...data.map((p) => Math.max(p.netSales, p.paymentsReceived))
  );
  // Round ceiling to a clean nice step for Y-axis ticks
  const yMax = Math.ceil(maxValue / 1000) * 1000 || maxValue;

  const activePoint = activeMonth ? data.find((d) => d.month === activeMonth) ?? null : null;

  return (
    <Card
      title="Tren Penjualan & Pembayaran"
      description="Perbandingan penjualan bersih (rekonsiliasi final) dan pembayaran masuk 6 bulan terakhir."
      actions={
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-[#4E6B6E]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#0D9488]" aria-hidden="true" />
            Penjualan bersih
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-[#16A34A]/80 ring-1 ring-[#16A34A]" aria-hidden="true" />
            Pembayaran masuk
          </span>
        </div>
      }
      className="h-full"
      bodyClassName="flex flex-col p-5"
    >
      <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl bg-[#EDF6F5]/80 p-3 sm:max-w-md">
        <div>
          <p className="text-xs text-[#4E6B6E]">Total 6 bulan</p>
          <p className="font-display text-base font-bold text-[#0F292E] tabular-nums">
            {formatIdr(totalNetSales)}
          </p>
        </div>
        <div className="border-l border-[#D7E8E5] pl-3">
          <p className="text-xs text-[#4E6B6E]">Dana diterima</p>
          <p className="font-display text-base font-bold text-[#15803D] tabular-nums">
            {formatIdr(totalPayments)}
          </p>
        </div>
      </div>

      {!hasData ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#D7E8E5] bg-[#F6FBFA] px-4 py-10 text-center">
          <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F7F4] text-[#0D9488]">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-medium text-[#0F292E]">
            Belum ada data penjualan dalam 6 bulan terakhir
          </p>
          <p className="mt-1 max-w-xs text-xs text-[#4E6B6E]">
            Grafik akan terisi otomatis setelah Anda menyelesaikan rekonsiliasi atau mencatat
            pembayaran mitra.
          </p>
        </div>
      ) : (
        <div className="relative">
          {/* Interactive summary strip when hovering or focusing a month */}
          <div
            className="mb-2 flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#4E6B6E]"
            aria-live="polite"
          >
            {activePoint ? (
              <>
                <span className="font-semibold text-[#0F292E]">{activePoint.label} ({activePoint.month}):</span>
                <span className="tabular-nums text-[#0F766E]">
                  Penjualan {formatIdr(activePoint.netSales)}
                </span>
                <span className="tabular-nums text-[#15803D]">
                  Masuk {formatIdr(activePoint.paymentsReceived)}
                </span>
              </>
            ) : (
              <span className="text-[#82A0A3]">
                Arahkan kursor atau fokus ke batang bulan untuk melihat nominal detail.
              </span>
            )}
          </div>

          <div
            className="flex gap-2"
            role="img"
            aria-label={`Grafik batang 6 bulan terakhir. Total penjualan bersih ${formatIdr(totalNetSales)}, total pembayaran masuk ${formatIdr(totalPayments)}.`}
          >
            {/* Y-axis labels */}
            <div className="flex h-44 shrink-0 flex-col justify-between pb-6 text-right text-[11px] text-[#82A0A3] tabular-nums sm:w-16">
              <span>{formatCompactIdr(yMax)}</span>
              <span>{formatCompactIdr(Math.round(yMax / 2))}</span>
              <span>Rp0</span>
            </div>

            {/* Plot area */}
            <div className="relative flex-1">
              <div className="pointer-events-none absolute inset-x-0 top-0 bottom-6 flex flex-col justify-between">
                <div className="border-t border-dashed border-[#D7E8E5]" />
                <div className="border-t border-dashed border-[#D7E8E5]" />
                <div className="border-t border-[#D7E8E5]" />
              </div>

              <div className="relative grid h-44 grid-cols-6 gap-1.5 sm:gap-3">
                {data.map((point) => {
                  const salesPct = Math.round((point.netSales / yMax) * 100);
                  const payPct = Math.round((point.paymentsReceived / yMax) * 100);
                  const isActive = activeMonth === point.month;

                  return (
                    <button
                      key={point.month}
                      type="button"
                      onMouseEnter={() => setActiveMonth(point.month)}
                      onMouseLeave={() => setActiveMonth(null)}
                      onFocus={() => setActiveMonth(point.month)}
                      onBlur={() => setActiveMonth(null)}
                      aria-label={`${point.label} ${point.month}: penjualan bersih ${formatIdr(point.netSales)}, pembayaran masuk ${formatIdr(point.paymentsReceived)}`}
                      className={`group flex h-full cursor-pointer flex-col items-center justify-end rounded-lg px-0.5 pb-0 pt-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#0D9488] ${
                        isActive ? 'bg-[#E6F7F4]/80' : 'hover:bg-[#E6F7F4]/40'
                      }`}
                    >
                      <div className="flex h-full w-full items-end justify-center gap-1 pb-2 sm:gap-1.5">
                        <span
                          className="block w-full max-w-[18px] rounded-t-md bg-[#0D9488] transition-all duration-200 group-hover:bg-[#0F766E]"
                          style={{ height: point.netSales > 0 ? `${Math.max(salesPct, 4)}%` : '2px', opacity: point.netSales > 0 ? 1 : 0.2 }}
                        />
                        <span
                          className="block w-full max-w-[18px] rounded-t-md bg-[#16A34A]/80 transition-all duration-200 group-hover:bg-[#15803D]"
                          style={{ height: point.paymentsReceived > 0 ? `${Math.max(payPct, 4)}%` : '2px', opacity: point.paymentsReceived > 0 ? 1 : 0.2 }}
                        />
                      </div>
                      <span
                        className={`h-6 pt-1 text-xs font-medium ${
                          isActive ? 'text-[#0F292E]' : 'text-[#4E6B6E]'
                        }`}
                      >
                        {point.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Screen-reader / keyboard accessible data table fallback */}
          <table className="sr-only">
            <caption>Data tren penjualan bersih dan pembayaran masuk 6 bulan terakhir</caption>
            <thead>
              <tr>
                <th>Bulan</th>
                <th>Penjualan Bersih</th>
                <th>Pembayaran Masuk</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.month}>
                  <td>{p.label} {p.month}</td>
                  <td>{formatIdr(p.netSales)}</td>
                  <td>{formatIdr(p.paymentsReceived)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function TopPartnersStockCard({ partners }: { partners: DashboardTopPartner[] }) {
  const maxStock = Math.max(1, ...partners.map((p) => p.partnerStockUnits));

  return (
    <Card
      title="Sebaran Stok di Mitra"
      description="Top 5 toko mitra dengan stok titipan atau sisa tagihan terbesar."
      actions={
        <Link
          href="/partners"
          className="cursor-pointer rounded-md text-xs font-medium text-[#0D9488] hover:text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
        >
          Semua Mitra
        </Link>
      }
      className="h-full"
      bodyClassName="flex flex-col p-5"
    >
      {partners.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[#D7E8E5] bg-[#F6FBFA] px-4 py-10 text-center">
          <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#E6F7F4] text-[#0D9488]">
            <Store className="h-5 w-5" aria-hidden="true" />
          </span>
          <p className="text-sm font-medium text-[#0F292E]">Belum ada stok di toko mitra</p>
          <p className="mt-1 text-xs text-[#4E6B6E]">
            Distribusikan produk ke toko mitra untuk memantau sebarannya di sini.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {partners.map((partner) => {
            const pct = Math.round((partner.partnerStockUnits / maxStock) * 100);
            return (
              <li key={partner.partnerId}>
                <Link
                  href={`/partners/${partner.partnerId}`}
                  className="group block cursor-pointer rounded-lg p-1.5 -mx-1.5 transition-colors hover:bg-[#EDF6F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-medium text-[#0F292E] group-hover:text-[#0F766E]">
                      {partner.partnerName}
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-[#0F292E] tabular-nums">
                      {formatQuantity(partner.partnerStockUnits)} unit
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E6F7F4]">
                    <div
                      className="h-full rounded-full bg-[#0D9488] transition-all duration-200 group-hover:bg-[#0F766E]"
                      style={{ width: partner.partnerStockUnits > 0 ? `${Math.max(pct, 6)}%` : '0%' }}
                    />
                  </div>
                  {partner.outstandingAmount > 0 && (
                    <p className="mt-1 text-[11px] font-medium text-[#B91C1C] tabular-nums">
                      Tagihan terbuka: {formatIdr(partner.outstandingAmount)}
                    </p>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
