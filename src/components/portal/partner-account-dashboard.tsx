'use client';

import * as React from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { KeyRound, LogOut, Plus, Store, Unlink } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type {
  LinkedPartnerStoreSummary,
  PartnerAccountUser,
} from '@/modules/partners/application/partner-account-service';
import type { PartnerPortalView } from '@/modules/partners/application/portal-service';
import { PartnerPortalClient } from './partner-portal-client';

interface PartnerAccountDashboardProps {
  account: PartnerAccountUser;
  initialStores: LinkedPartnerStoreSummary[];
  initialActiveStoreId: string | null;
  initialPortalView: PartnerPortalView | null;
  todayDate: string;
}

export function PartnerAccountDashboard({
  account,
  initialStores,
  initialActiveStoreId,
  initialPortalView,
  todayDate,
}: PartnerAccountDashboardProps) {
  const router = useRouter();
  const [stores, setStores] = React.useState<LinkedPartnerStoreSummary[]>(initialStores);
  const [activeStoreId, setActiveStoreId] = React.useState<string | null>(initialActiveStoreId);
  const [portalView, setPortalView] = React.useState<PartnerPortalView | null>(initialPortalView);
  const [claimModalOpen, setClaimModalOpen] = React.useState(false);
  const [unlinkModalOpen, setUnlinkModalOpen] = React.useState(false);
  const [claimCode, setClaimCode] = React.useState('');
  const [claiming, setClaiming] = React.useState(false);
  const [unlinking, setUnlinking] = React.useState(false);
  const [switching, setSwitching] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const activeStore = stores.find((s) => s.partnerId === activeStoreId) ?? null;

  async function loadStorePortal(partnerId: string) {
    setSwitching(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/portal/stores/${encodeURIComponent(partnerId)}`);
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.portal) {
        setFeedback({
          tone: 'danger',
          message: json?.error?.message || 'Gagal memuat data toko.',
        });
        return;
      }
      setActiveStoreId(partnerId);
      setPortalView(json.portal as PartnerPortalView);
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat memuat data toko.' });
    } finally {
      setSwitching(false);
    }
  }

  async function handleClaimStore(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const trimmed = claimCode.trim().toUpperCase();
    if (!trimmed) {
      setFeedback({ tone: 'danger', message: 'Masukkan Kode Toko dari produsen.' });
      return;
    }

    setClaiming(true);
    try {
      const res = await fetch('/api/portal/stores/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmed }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.store) {
        setFeedback({
          tone: 'danger',
          message: json?.error?.message || 'Kode toko tidak ditemukan.',
        });
        return;
      }

      const claimed = json.store as LinkedPartnerStoreSummary;
      setStores((prev) => {
        const exists = prev.some((s) => s.partnerId === claimed.partnerId);
        return exists ? prev : [claimed, ...prev];
      });
      setClaimCode('');
      setClaimModalOpen(false);
      await loadStorePortal(claimed.partnerId);
      setFeedback({
        tone: 'success',
        message: `Berhasil terhubung ke ${claimed.partnerName} (${claimed.businessName}).`,
      });
    } catch {
      setFeedback({ tone: 'danger', message: 'Gagal menghubungkan kode toko.' });
    } finally {
      setClaiming(false);
    }
  }

  async function handleUnlinkActiveStore() {
    if (!activeStoreId) return;
    setUnlinking(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/portal/stores/${encodeURIComponent(activeStoreId)}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: json?.error?.message || 'Gagal memutuskan koneksi produsen.',
        });
        return;
      }

      const remaining = stores.filter((s) => s.partnerId !== activeStoreId);
      setStores(remaining);
      setUnlinkModalOpen(false);
      if (remaining.length > 0 && remaining[0]) {
        await loadStorePortal(remaining[0].partnerId);
      } else {
        setActiveStoreId(null);
        setPortalView(null);
      }
      setFeedback({
        tone: 'success',
        message: 'Koneksi dengan produsen berhasil dilepas dari akun ini.',
      });
    } catch {
      setFeedback({ tone: 'danger', message: 'Gagal menghubungi server.' });
    } finally {
      setUnlinking(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch('/api/portal/auth/logout', { method: 'POST' });
      router.push('/mitra/login');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#EDF6F5] text-[#0F292E]">
      {/* Top Partner Account Bar */}
      <header className="bg-[#0F766E] text-white shadow-sm">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <Image
              src="/logo-mark.png"
              alt="Logo TitipTrack"
              width={36}
              height={36}
              unoptimized
              className="h-9 w-9 shrink-0 rounded-lg"
            />
            <div className="min-w-0">
              <p className="truncate text-xs text-teal-100/85">Akun Toko Mitra</p>
              <h1 className="font-display truncate text-base font-bold text-white">
                {account.name}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {stores.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFeedback(null);
                  setClaimModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hubungkan Produsen</span>
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/15 hover:text-white"
              disabled={loggingOut}
              onClick={handleLogout}
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </Button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-4 px-4 pt-5">
        {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

        {stores.length === 0 ? (
          <Card className="mx-auto max-w-lg p-6 sm:p-8">
            <form onSubmit={handleClaimStore} className="space-y-4">
              <div className="flex flex-col items-center text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#CCFBF1] text-[#0F766E]">
                  <KeyRound className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="font-display text-lg font-bold text-[#0F292E]">
                  Mulai Pantau Barang Titipan Anda
                </h2>
                <p className="mt-1 text-sm text-[#4E6B6E]">
                  Masukkan 6 karakter <strong>Kode Toko</strong> yang diberikan oleh produsen untuk menampilkan stok titipan, laporan penjualan, retur, dan tagihan.
                </p>
              </div>

              <Input
                label="Kode Toko dari Produsen"
                value={claimCode}
                onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
                placeholder="Contoh: A7K9M2"
                maxLength={12}
                disabled={claiming}
                className="font-mono uppercase tracking-wider"
              />

              <Button
                type="submit"
                variant="primary"
                className="w-full justify-center"
                disabled={claiming}
              >
                {claiming ? 'Menghubungkan...' : 'Hubungkan Toko Sekarang'}
              </Button>
            </form>
          </Card>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {stores.map((store) => {
                const isSelected = store.partnerId === activeStoreId;
                return (
                  <button
                    key={store.partnerId}
                    type="button"
                    disabled={switching}
                    onClick={() => loadStorePortal(store.partnerId)}
                    className={`inline-flex cursor-pointer items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'border-[#0D9488] bg-[#0F766E] font-semibold text-white shadow-sm'
                        : 'border-[#D7E8E5] bg-white text-[#0F292E] hover:bg-[#F2FAF9]'
                    }`}
                  >
                    <Store className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {store.businessName} — {store.partnerName}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeStore && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-[#B91C1C] hover:bg-[#FEF2F2] hover:text-[#991B1B]"
                onClick={() => setUnlinkModalOpen(true)}
              >
                <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Putuskan Koneksi</span>
              </Button>
            )}
          </div>
        )}
      </div>

      {portalView && activeStoreId && (
        <PartnerPortalClient
          key={activeStoreId}
          embedded
          apiBasePath={`/api/portal/stores/${encodeURIComponent(activeStoreId)}`}
          initialData={portalView}
          todayDate={todayDate}
        />
      )}

      {/* Modal Tambah / Hubungkan Produsen Baru */}
      <Dialog
        open={claimModalOpen}
        onClose={() => {
          if (!claiming) {
            setClaimModalOpen(false);
          }
        }}
        title="Hubungkan Produsen Baru"
        description="Masukkan 6 karakter Kode Toko yang diberikan oleh produsen."
      >
        <form onSubmit={handleClaimStore} className="space-y-4">
          <Input
            label="Kode Toko"
            value={claimCode}
            onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
            placeholder="Contoh: A7K9M2"
            maxLength={12}
            disabled={claiming}
            className="font-mono uppercase tracking-wider"
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={claiming}
              onClick={() => setClaimModalOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" disabled={claiming}>
              {claiming ? 'Menghubungkan...' : 'Hubungkan'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal Konfirmasi Putus Koneksi */}
      <Dialog
        open={unlinkModalOpen}
        onClose={() => {
          if (!unlinking) {
            setUnlinkModalOpen(false);
          }
        }}
        title="Putuskan Koneksi Produsen?"
        description={
          activeStore
            ? `Anda akan melepas koneksi dengan ${activeStore.businessName} (${activeStore.partnerName}) dari akun ini. Data riwayat di sisi produsen tetap aman dan Anda dapat menghubungkannya kembali kapan saja dengan Kode Toko.`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={unlinking}
              onClick={() => setUnlinkModalOpen(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={unlinking}
              onClick={handleUnlinkActiveStore}
            >
              {unlinking ? 'Memproses...' : 'Ya, Putuskan Koneksi'}
            </Button>
          </div>
        }
      />
    </div>
  );
}
