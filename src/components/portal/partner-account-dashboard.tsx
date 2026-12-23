'use client';

import * as React from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { KeyRound, LogOut, Plus, Store } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
  const [showClaimForm, setShowClaimForm] = React.useState(initialStores.length === 0);
  const [claimCode, setClaimCode] = React.useState('');
  const [claiming, setClaiming] = React.useState(false);
  const [switching, setSwitching] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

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
      setShowClaimForm(false);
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
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowClaimForm((prev) => !prev)}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tambah Kode Toko</span>
            </Button>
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

        {showClaimForm && (
          <Card className="p-4 sm:p-5">
            <form onSubmit={handleClaimStore} className="space-y-3">
              <div className="flex items-start gap-2.5">
                <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-[#0D9488]" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-[#0F292E]">
                    Hubungkan dengan Produsen (Kode Toko)
                  </h2>
                  <p className="text-xs text-[#4E6B6E]">
                    Masukkan 6 karakter Kode Toko yang diberikan oleh produsen untuk menampilkan stok titipan dan tagihan Anda.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <Input
                    label="Kode Toko"
                    value={claimCode}
                    onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
                    placeholder="Contoh: A7K9M2"
                    maxLength={12}
                    disabled={claiming}
                    className="font-mono uppercase tracking-wider"
                  />
                </div>
                <Button type="submit" variant="primary" disabled={claiming}>
                  {claiming ? 'Menghubungkan...' : 'Hubungkan Toko'}
                </Button>
              </div>
            </form>
          </Card>
        )}

        {stores.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {stores.map((store) => {
              const isSelected = store.partnerId === activeStoreId;
              return (
                <button
                  key={store.partnerId}
                  type="button"
                  disabled={switching}
                  onClick={() => loadStorePortal(store.partnerId)}
                  className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs transition-colors ${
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
        )}

        {stores.length === 0 && !showClaimForm && (
          <Card className="p-6 text-center">
            <p className="text-sm font-medium text-[#0F292E]">
              Belum ada toko yang terhubung ke akun ini.
            </p>
            <p className="mt-1 text-xs text-[#4E6B6E]">
              Klik tombol &ldquo;Tambah Kode Toko&rdquo; di atas dan masukkan kode dari produsen Anda.
            </p>
          </Card>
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
    </div>
  );
}
