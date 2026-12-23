'use client';

import * as React from 'react';
import { CheckCircle2, Copy, Crown, MessageCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatBusinessDateTime } from '@/lib/date';
import type { WorkspacePlanSummary } from '@/modules/plans/application/plan-service';

interface PlanStatusCardProps {
  summary: WorkspacePlanSummary;
  userEmail: string;
  userName: string;
  supportWhatsapp: string;
}

export function PlanStatusCard({
  summary,
  userEmail,
  userName,
  supportWhatsapp,
}: PlanStatusCardProps) {
  const [copied, setCopied] = React.useState(false);
  const isPro = summary.plan === 'PRO';

  const requestMessage = `Halo Admin TitipTrack, saya ingin upgrade ke Paket Pro (Rp99.000 sekali beli).\nNama: ${userName}\nEmail: ${userEmail}\nWorkspace ID: ${summary.workspaceId}`;
  const cleanWa = supportWhatsapp.replace(/\D/g, '');
  const waHref = cleanWa
    ? `https://wa.me/${cleanWa}?text=${encodeURIComponent(requestMessage)}`
    : null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(requestMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  const usageRows = summary.limits
    ? [
        {
          label: 'Toko Mitra',
          used: summary.usage.partners,
          max: summary.limits.maxPartners,
        },
        {
          label: 'Produk',
          used: summary.usage.products,
          max: summary.limits.maxProducts,
        },
        {
          label: 'Transaksi Penitipan',
          used: summary.usage.consignments,
          max: summary.limits.maxConsignments,
        },
      ]
    : [];

  return (
    <div id="paket">
      <Card
        title="Paket Langganan Usaha"
        description={
          isPro
            ? 'Usaha Anda aktif menggunakan Paket Pro tanpa batas pemakaian.'
            : 'Anda sedang menggunakan Paket Gratis. Upgrade sekali beli untuk membuka seluruh batas.'
        }
        actions={
          isPro ? (
            <Badge tone="primary" showIcon={false}>
              <Crown className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
              Paket Pro · Aktif Selamanya
            </Badge>
          ) : (
            <Badge tone="neutral" showIcon={false}>
              Paket Gratis
            </Badge>
          )
        }
      >
        {isPro ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#15803D]">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Semua fitur & kuota tidak terbatas aktif
              </p>
              <p className="text-xs text-[#4E6B6E] tabular-nums">
                Pemakaian saat ini: {summary.usage.partners} toko mitra · {summary.usage.products}{' '}
                produk · {summary.usage.consignments} transaksi penitipan.
              </p>
              {summary.planUpdatedAt && (
                <p className="text-xs text-[#82A0A3]">
                  Diaktifkan pada {formatBusinessDateTime(summary.planUpdatedAt)}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Usage meters */}
            <div className="space-y-3 lg:col-span-7">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#4E6B6E]">
                Kuota Paket Gratis
              </p>
              {usageRows.map((row) => {
                const pct = Math.min(100, Math.round((row.used / row.max) * 100));
                const reached = row.used >= row.max;
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium text-[#0F292E]">{row.label}</span>
                      <span
                        className={`font-semibold tabular-nums ${
                          reached ? 'text-[#B91C1C]' : 'text-[#0F292E]'
                        }`}
                      >
                        {row.used} / {row.max}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E6F7F4]">
                      <div
                        className={`h-full rounded-full transition-all ${
                          reached ? 'bg-[#DC2626]' : 'bg-[#0D9488]'
                        }`}
                        style={{ width: `${Math.max(pct, row.used > 0 ? 8 : 0)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Upgrade Pro CTA */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#99F6E4] bg-[#E6F7F4]/80 p-4 lg:col-span-5">
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-display text-sm font-bold text-[#0F292E]">Paket Pro</p>
                  <p className="font-display text-lg font-bold text-[#0F766E] tabular-nums">
                    Rp99.000
                  </p>
                </div>
                <p className="text-xs font-medium text-[#0F766E]">Sekali beli · Akses selamanya</p>
                <ul className="mt-3 space-y-1.5 text-xs text-[#0F292E]">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" aria-hidden="true" />
                    Toko mitra tanpa batas
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" aria-hidden="true" />
                    Produk & varian harga tanpa batas
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#0D9488]" aria-hidden="true" />
                    Transaksi penitipan tanpa batas
                  </li>
                </ul>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {waHref ? (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#0D9488] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden="true" />
                    Upgrade Pro via WhatsApp
                  </a>
                ) : (
                  <Button size="sm" className="w-full" onClick={handleCopy}>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    {copied ? 'Format Konfirmasi Disalin!' : 'Salin Permintaan Upgrade Pro'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
