'use client';

import * as React from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ClipboardList,
  Package,
  Receipt,
  RotateCcw,
  Store,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatBusinessDate } from '@/lib/date';
import { formatIdr, formatQuantity } from '@/lib/money';
import type { PartnerPortalView } from '@/modules/partners/application/portal-service';

interface PartnerPortalClientProps {
  token?: string;
  apiBasePath?: string;
  embedded?: boolean;
  initialData: PartnerPortalView;
  todayDate: string;
}

type PortalTab = 'stok' | 'lapor' | 'retur' | 'riwayat';

export function PartnerPortalClient({
  token = '',
  apiBasePath,
  embedded = false,
  initialData,
  todayDate,
}: PartnerPortalClientProps) {
  const baseUrl = apiBasePath ?? `/api/portal/${encodeURIComponent(token)}`;
  const router = useRouter();
  const [data, setData] = React.useState<PartnerPortalView>(initialData);
  const [tab, setTab] = React.useState<PortalTab>('stok');
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  // Stock report (reconciliation draft) state
  const [periodStart, setPeriodStart] = React.useState(todayDate);
  const [periodEnd, setPeriodEnd] = React.useState(todayDate);
  const [physicalByProduct, setPhysicalByProduct] = React.useState<Record<string, string>>(() =>
    Object.fromEntries(
      initialData.stockPositions
        .filter((p) => p.partnerQuantity > 0)
        .map((p) => [p.productId, String(p.partnerQuantity)])
    )
  );
  const [recNotes, setRecNotes] = React.useState('');
  const [submittingRec, setSubmittingRec] = React.useState(false);

  // Return request state
  const availableForReturn = data.stockPositions.filter((p) => p.partnerQuantity > 0);
  const [retProductId, setRetProductId] = React.useState(
    availableForReturn[0]?.productId ?? ''
  );
  const [retQty, setRetQty] = React.useState('1');
  const [retCondition, setRetCondition] = React.useState('Baik / Layak Jual');
  const [retNotes, setRetNotes] = React.useState('');
  const [submittingRet, setSubmittingRet] = React.useState(false);

  const totalStock = data.stockPositions.reduce((s, p) => s + p.partnerQuantity, 0);
  const totalTransit = data.stockPositions.reduce((s, p) => s + p.returnTransitQuantity, 0);
  const totalOutstanding = data.recentInvoices.reduce((s, i) => s + i.outstandingAmount, 0);

  async function refreshPortal() {
    const res = await fetch(baseUrl);
    if (res.ok) {
      const json = await res.json();
      if (json?.portal) {
        setData(json.portal);
        setPhysicalByProduct(
          Object.fromEntries(
            (json.portal as PartnerPortalView).stockPositions
              .filter((p) => p.partnerQuantity > 0)
              .map((p) => [p.productId, String(p.partnerQuantity)])
          )
        );
      }
    }
    router.refresh();
  }

  async function handleSubmitReconciliation(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const activeItems = data.stockPositions.filter((p) => p.partnerQuantity > 0);
    if (activeItems.length === 0) {
      setFeedback({ tone: 'danger', message: 'Tidak ada stok aktif yang dapat dilaporkan.' });
      return;
    }

    setSubmittingRec(true);
    try {
      const items = activeItems.map((p) => ({
        productId: p.productId,
        physicalRemaining: Math.max(0, Number(physicalByProduct[p.productId] ?? p.partnerQuantity)),
        returnedQuantity: 0,
        damagedQuantity: 0,
        lostQuantity: 0,
        returnCondition: 'Baik',
        lineNotes: '',
      }));

      const res = await fetch(`${baseUrl}/reconciliations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          periodStart,
          periodEnd,
          notes: recNotes,
          items,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: json?.error?.message || 'Gagal mengirim laporan stok.',
        });
        return;
      }

      setRecNotes('');
      await refreshPortal();
      setFeedback({
        tone: 'success',
        message:
          'Laporan stok terjual berhasil dikirim sebagai Draft dan menunggu konfirmasi dari produsen.',
      });
      setTab('riwayat');
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat mengirim laporan stok.' });
    } finally {
      setSubmittingRec(false);
    }
  }

  async function handleSubmitReturn(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!retProductId) {
      setFeedback({ tone: 'danger', message: 'Pilih produk yang akan diretur.' });
      return;
    }

    setSubmittingRet(true);
    try {
      const res = await fetch(`${baseUrl}/returns`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: retProductId,
          quantity: Number(retQty),
          condition: retCondition,
          notes: retNotes,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: json?.error?.message || 'Gagal mengajukan retur barang.',
        });
        return;
      }

      setRetNotes('');
      setRetQty('1');
      await refreshPortal();
      setFeedback({
        tone: 'success',
        message: 'Pengajuan retur tercatat (Dalam Transit Retur) dan menunggu penerimaan produsen.',
      });
      setTab('stok');
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat mengajukan retur.' });
    } finally {
      setSubmittingRet(false);
    }
  }

  return (
    <div className={embedded ? 'text-[#0F292E]' : 'min-h-screen bg-[#EDF6F5] text-[#0F292E]'}>
      {!embedded && (
        /* Top Partner Brand Bar */
        <header className="bg-[#0F766E] text-white shadow-sm">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src="/logo-mark.png"
              alt="Logo TitipTrack"
              width={38}
              height={38}
              unoptimized
              className="h-9 w-9 shrink-0 rounded-lg"
            />
            <div className="min-w-0">
              <p className="truncate text-xs text-teal-100/85">
                Portal Toko Mitra · {data.businessName}
              </p>
              <h1 className="font-display truncate text-base font-bold text-white sm:text-lg">
                {data.partner.name}
              </h1>
            </div>
          </div>
          <Badge tone="primary" showIcon={false} className="shrink-0 bg-white/15 text-white border-white/25">
            <Store className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            Mitra Aktif
          </Badge>
        </div>
      </header>
      )}

      <main className="mx-auto max-w-4xl space-y-5 px-4 py-5 sm:py-6">
        {/* 3 Summary KPIs */}
        <div className="grid gap-3 sm:grid-cols-3">
          <Card bodyClassName="p-4">
            <p className="text-xs font-medium text-[#4E6B6E]">Stok Titipan Saat Ini</p>
            <p className="font-display mt-1 text-2xl font-bold text-[#0F292E] tabular-nums">
              {formatQuantity(totalStock)}
            </p>
            <p className="mt-0.5 text-xs text-[#82A0A3]">Total unit tersedia di toko</p>
          </Card>

          <Card bodyClassName="p-4">
            <p className="text-xs font-medium text-[#4E6B6E]">Dalam Transit Retur</p>
            <p className="font-display mt-1 text-2xl font-bold text-[#B45309] tabular-nums">
              {formatQuantity(totalTransit)}
            </p>
            <p className="mt-0.5 text-xs text-[#82A0A3]">Menunggu diterima produsen</p>
          </Card>

          <Card bodyClassName="p-4">
            <p className="text-xs font-medium text-[#4E6B6E]">Sisa Tagihan Terbuka</p>
            <p
              className={`font-display mt-1 text-2xl font-bold tabular-nums ${
                totalOutstanding > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
              }`}
            >
              {formatIdr(totalOutstanding)}
            </p>
            <p className="mt-0.5 text-xs text-[#82A0A3]">Kewajiban pembayaran</p>
          </Card>
        </div>

        {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

        {/* Navigation Tabs */}
        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-[#D7E8E5] bg-white p-1.5 sm:grid-cols-4">
          {[
            { id: 'stok' as const, label: 'Stok Titipan', icon: Package },
            { id: 'lapor' as const, label: 'Lapor Terjual', icon: ClipboardList },
            { id: 'retur' as const, label: 'Ajukan Retur', icon: RotateCcw },
            { id: 'riwayat' as const, label: 'Tagihan & Riwayat', icon: Receipt },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? 'bg-[#0D9488] text-white shadow-xs'
                    : 'text-[#4E6B6E] hover:bg-[#EDF6F5] hover:text-[#0F292E]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab 1: Stok Titipan */}
        {tab === 'stok' && (
          <Card
            title="Stok Barang Titipan di Toko Anda"
            description="Sisa stok aktif yang siap dijual dan barang yang sedang dalam proses retur."
          >
            {data.stockPositions.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#4E6B6E]">
                Belum ada stok titipan aktif di toko Anda saat ini.
              </p>
            ) : (
              <ul className="divide-y divide-[#E2EEEC]">
                {data.stockPositions.map((pos) => (
                  <li
                    key={pos.productId}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div>
                      <p className="font-semibold text-[#0F292E]">{pos.productName}</p>
                      {pos.returnTransitQuantity > 0 && (
                        <p className="text-xs text-[#B45309] tabular-nums">
                          {formatQuantity(pos.returnTransitQuantity)} {pos.productUnit} dalam transit
                          retur
                        </p>
                      )}
                    </div>
                    <Badge tone={pos.partnerQuantity > 0 ? 'primary' : 'neutral'} showIcon={false}>
                      {formatQuantity(pos.partnerQuantity)} {pos.productUnit}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {/* Tab 2: Lapor Stok Terjual (Draft Rekonsiliasi) */}
        {tab === 'lapor' && (
          <Card
            title="Lapor Sisa Stok / Penjualan"
            description="Masukkan jumlah sisa fisik barang di toko saat ini. Laporan masuk sebagai Draft untuk dikonfirmasi produsen."
          >
            {availableForReturn.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#4E6B6E]">
                Tidak ada stok aktif yang dapat dilaporkan.
              </p>
            ) : (
              <form onSubmit={handleSubmitReconciliation} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="portal-rec-start"
                      className="mb-1 block text-xs font-medium text-[#0F292E]"
                    >
                      Periode Mulai
                    </label>
                    <input
                      id="portal-rec-start"
                      type="date"
                      value={periodStart}
                      onChange={(e) => setPeriodStart(e.target.value)}
                      required
                      className="h-9 w-full rounded-lg border border-[#D7E8E5] bg-white px-3 text-sm text-[#0F292E] focus:border-[#0D9488] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="portal-rec-end"
                      className="mb-1 block text-xs font-medium text-[#0F292E]"
                    >
                      Periode Akhir
                    </label>
                    <input
                      id="portal-rec-end"
                      type="date"
                      value={periodEnd}
                      onChange={(e) => setPeriodEnd(e.target.value)}
                      required
                      className="h-9 w-full rounded-lg border border-[#D7E8E5] bg-white px-3 text-sm text-[#0F292E] focus:border-[#0D9488] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="divide-y divide-[#E2EEEC] rounded-xl border border-[#D7E8E5] bg-[#F6FBFA] px-3">
                  {availableForReturn.map((pos) => {
                    const rem = Number(physicalByProduct[pos.productId] ?? pos.partnerQuantity);
                    const estSold = Math.max(0, pos.partnerQuantity - rem);
                    return (
                      <div
                        key={pos.productId}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#0F292E]">{pos.productName}</p>
                          <p className="text-xs text-[#4E6B6E] tabular-nums">
                            Stok tercatat: {pos.partnerQuantity} {pos.productUnit} · Perkiraan laku:{' '}
                            <strong className="text-[#0F766E]">
                              {estSold} {pos.productUnit}
                            </strong>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor={`phys-${pos.productId}`}
                            className="text-xs text-[#4E6B6E]"
                          >
                            Sisa fisik:
                          </label>
                          <input
                            id={`phys-${pos.productId}`}
                            type="number"
                            min={0}
                            max={pos.partnerQuantity}
                            value={physicalByProduct[pos.productId] ?? ''}
                            onChange={(e) =>
                              setPhysicalByProduct((prev) => ({
                                ...prev,
                                [pos.productId]: e.target.value,
                              }))
                            }
                            required
                            className="h-9 w-24 rounded-lg border border-[#D7E8E5] bg-white px-2.5 text-right text-sm font-semibold text-[#0F292E] tabular-nums focus:border-[#0D9488] focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label
                    htmlFor="portal-rec-notes"
                    className="mb-1 block text-xs font-medium text-[#0F292E]"
                  >
                    Catatan (opsional)
                  </label>
                  <input
                    id="portal-rec-notes"
                    type="text"
                    value={recNotes}
                    onChange={(e) => setRecNotes(e.target.value)}
                    placeholder="Contoh: Sisa stok di rak etalase depan"
                    className="h-9 w-full rounded-lg border border-[#D7E8E5] bg-white px-3 text-sm text-[#0F292E] focus:border-[#0D9488] focus:outline-none"
                  />
                </div>

                <Button type="submit" loading={submittingRec}>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Kirim Laporan Stok
                </Button>
              </form>
            )}
          </Card>
        )}

        {/* Tab 3: Ajukan Retur */}
        {tab === 'retur' && (
          <Card
            title="Ajukan Retur Barang ke Produsen"
            description="Laporkan barang yang akan dikembalikan agar masuk antrean Transit Retur produsen."
          >
            {availableForReturn.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#4E6B6E]">
                Tidak ada stok aktif yang dapat diretur.
              </p>
            ) : (
              <form onSubmit={handleSubmitReturn} className="space-y-4">
                <div>
                  <label
                    htmlFor="portal-ret-prod"
                    className="mb-1 block text-xs font-medium text-[#0F292E]"
                  >
                    Pilih Produk
                  </label>
                  <select
                    id="portal-ret-prod"
                    value={retProductId}
                    onChange={(e) => setRetProductId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#D7E8E5] bg-white px-3 text-sm text-[#0F292E] focus:border-[#0D9488] focus:outline-none"
                  >
                    {availableForReturn.map((p) => (
                      <option key={p.productId} value={p.productId}>
                        {p.productName} (tersedia {p.partnerQuantity} {p.productUnit})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="portal-ret-qty"
                      className="mb-1 block text-xs font-medium text-[#0F292E]"
                    >
                      Jumlah Retur
                    </label>
                    <input
                      id="portal-ret-qty"
                      type="number"
                      min={1}
                      value={retQty}
                      onChange={(e) => setRetQty(e.target.value)}
                      required
                      className="h-9 w-full rounded-lg border border-[#D7E8E5] bg-white px-3 text-sm text-[#0F292E] tabular-nums focus:border-[#0D9488] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="portal-ret-cond"
                      className="mb-1 block text-xs font-medium text-[#0F292E]"
                    >
                      Kondisi Barang
                    </label>
                    <input
                      id="portal-ret-cond"
                      type="text"
                      value={retCondition}
                      onChange={(e) => setRetCondition(e.target.value)}
                      required
                      placeholder="Contoh: Baik / Mendekati kadaluarsa"
                      className="h-9 w-full rounded-lg border border-[#D7E8E5] bg-white px-3 text-sm text-[#0F292E] focus:border-[#0D9488] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="portal-ret-notes"
                    className="mb-1 block text-xs font-medium text-[#0F292E]"
                  >
                    Alasan / Catatan (opsional)
                  </label>
                  <input
                    id="portal-ret-notes"
                    type="text"
                    value={retNotes}
                    onChange={(e) => setRetNotes(e.target.value)}
                    placeholder="Contoh: Siap diambil kurir besok pagi"
                    className="h-9 w-full rounded-lg border border-[#D7E8E5] bg-white px-3 text-sm text-[#0F292E] focus:border-[#0D9488] focus:outline-none"
                  />
                </div>

                <Button type="submit" loading={submittingRet}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Kirim Pengajuan Retur
                </Button>
              </form>
            )}
          </Card>
        )}

        {/* Tab 4: Tagihan & Riwayat */}
        {tab === 'riwayat' && (
          <div className="space-y-4">
            <Card title="Tagihan Terbaru">
              {data.recentInvoices.length === 0 ? (
                <p className="text-sm text-[#4E6B6E]">Belum ada tagihan diterbitkan.</p>
              ) : (
                <ul className="divide-y divide-[#E2EEEC] text-sm">
                  {data.recentInvoices.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div>
                        <p className="font-semibold text-[#0F292E]">
                          {inv.invoiceNumber ?? inv.id}
                        </p>
                        <p className="text-xs text-[#4E6B6E]">
                          Terbit {formatBusinessDate(inv.issueDate)}
                          {inv.dueDate ? ` · JT ${formatBusinessDate(inv.dueDate)}` : ''}
                        </p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-semibold text-[#0F292E]">
                          {inv.outstandingAmount > 0
                            ? `Sisa ${formatIdr(inv.outstandingAmount)}`
                            : formatIdr(inv.totalAmount)}
                        </p>
                        <Badge
                          tone={
                            inv.status === 'PAID'
                              ? 'success'
                              : inv.status === 'PARTIALLY_PAID'
                                ? 'warning'
                                : 'info'
                          }
                          showIcon={false}
                        >
                          {inv.status === 'PAID'
                            ? 'Lunas'
                            : inv.status === 'PARTIALLY_PAID'
                              ? 'Sebagian'
                              : 'Belum Dibayar'}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Riwayat Laporan Stok & Penitipan">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#4E6B6E]">
                    Laporan Stok / Rekonsiliasi
                  </p>
                  {data.recentReconciliations.length === 0 ? (
                    <p className="text-xs text-[#4E6B6E]">Belum ada laporan.</p>
                  ) : (
                    <ul className="divide-y divide-[#E2EEEC] text-xs">
                      {data.recentReconciliations.map((r) => (
                        <li key={r.id} className="flex items-center justify-between gap-2 py-2">
                          <div>
                            <p className="font-semibold text-[#0F292E]">
                              {r.referenceNumber ?? 'Draft Laporan'}
                            </p>
                            <p className="text-[#4E6B6E]">
                              {formatBusinessDate(r.periodStart)} – {formatBusinessDate(r.periodEnd)}
                            </p>
                          </div>
                          <Badge
                            tone={r.status === 'FINAL' ? 'success' : 'warning'}
                            showIcon={false}
                          >
                            {r.status === 'FINAL' ? 'Terkonfirmasi' : 'Menunggu'}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#4E6B6E]">
                    Pengiriman Masuk
                  </p>
                  {data.recentConsignments.length === 0 ? (
                    <p className="text-xs text-[#4E6B6E]">Belum ada pengiriman.</p>
                  ) : (
                    <ul className="divide-y divide-[#E2EEEC] text-xs">
                      {data.recentConsignments.map((c) => (
                        <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                          <div>
                            <p className="font-semibold text-[#0F292E]">
                              {c.referenceNumber ?? c.id}
                            </p>
                            <p className="text-[#4E6B6E]">
                              {formatBusinessDate(c.consignmentDate)}
                            </p>
                          </div>
                          <span className="font-semibold text-[#0F292E] tabular-nums">
                            {formatQuantity(c.totalQuantity)} unit
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </Card>
          </div>
        )}
      </main>
    </div>
  );
}
