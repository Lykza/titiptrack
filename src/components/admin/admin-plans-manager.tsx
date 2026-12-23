'use client';

import * as React from 'react';
import { Crown, Search, ShieldCheck } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatBusinessDateTime } from '@/lib/date';
import type {
  SuperAdminWorkspaceRow,
  WorkspacePlan,
} from '@/modules/plans/application/plan-service';

interface AdminPlansManagerProps {
  initialWorkspaces: SuperAdminWorkspaceRow[];
}

export function AdminPlansManager({ initialWorkspaces }: AdminPlansManagerProps) {
  const [workspaces, setWorkspaces] = React.useState<SuperAdminWorkspaceRow[]>(initialWorkspaces);
  const [search, setSearch] = React.useState('');
  const [filterPlan, setFilterPlan] = React.useState<'ALL' | WorkspacePlan>('ALL');
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return workspaces.filter((ws) => {
      if (filterPlan !== 'ALL' && ws.plan !== filterPlan) return false;
      if (!q) return true;
      return (
        ws.workspaceName.toLowerCase().includes(q) ||
        (ws.ownerEmail ?? '').toLowerCase().includes(q) ||
        (ws.ownerName ?? '').toLowerCase().includes(q) ||
        ws.workspaceId.toLowerCase().includes(q)
      );
    });
  }, [workspaces, search, filterPlan]);

  const proCount = workspaces.filter((w) => w.plan === 'PRO').length;
  const freeCount = workspaces.length - proCount;

  async function handleTogglePlan(row: SuperAdminWorkspaceRow, nextPlan: WorkspacePlan) {
    setBusyId(row.workspaceId);
    setFeedback(null);

    try {
      const res = await fetch('/api/admin/plans', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: row.workspaceId, plan: nextPlan }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data?.error?.message || 'Gagal memperbarui paket workspace.',
        });
        return;
      }

      setWorkspaces((prev) =>
        prev.map((w) =>
          w.workspaceId === row.workspaceId
            ? {
                ...w,
                plan: nextPlan,
                planUpdatedAt: data?.updated?.planUpdatedAt ?? new Date().toISOString(),
              }
            : w
        )
      );
      setFeedback({
        tone: 'success',
        message: `${row.ownerEmail || row.workspaceName} berhasil diubah ke Paket ${
          nextPlan === 'PRO' ? 'Pro' : 'Gratis'
        }.`,
      });
    } catch {
      setFeedback({
        tone: 'danger',
        message: 'Koneksi gagal saat memperbarui paket.',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F766E]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Panel Super Admin
          </p>
          <h1 className="font-display mt-0.5 text-xl font-bold text-[#0F292E] lg:text-2xl">
            Kelola Paket Pengguna
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="neutral" showIcon={false}>
            Total Usaha: {workspaces.length}
          </Badge>
          <Badge tone="neutral" showIcon={false}>
            Gratis: {freeCount}
          </Badge>
          <Badge tone="primary" showIcon={false}>
            Pro: {proCount}
          </Badge>
        </div>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      <Card bodyClassName="p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#82A0A3]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari email, nama usaha, atau ID..."
              aria-label="Cari workspace"
              className="h-9 w-full rounded-lg border border-[#D7E8E5] bg-white pl-9 pr-3 text-sm text-[#0F292E] placeholder:text-[#82A0A3] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20"
            />
          </div>

          <div className="flex items-center gap-1.5 rounded-xl bg-[#EDF6F5] p-1">
            {(['ALL', 'FREE', 'PRO'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterPlan(tab)}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filterPlan === tab
                    ? 'bg-white text-[#0F292E] shadow-xs'
                    : 'text-[#4E6B6E] hover:text-[#0F292E]'
                }`}
              >
                {tab === 'ALL' ? 'Semua' : tab === 'FREE' ? 'Gratis' : 'Pro'}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#D7E8E5] text-xs font-semibold text-[#4E6B6E]">
                <th className="py-2.5 pr-3">Usaha & Pemilik</th>
                <th className="px-3 py-2.5 text-center">Mitra</th>
                <th className="px-3 py-2.5 text-center">Produk</th>
                <th className="px-3 py-2.5 text-center">Penitipan</th>
                <th className="px-3 py-2.5 text-center">Paket</th>
                <th className="py-2.5 pl-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2EEEC]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-[#4E6B6E]">
                    Tidak ada workspace yang cocok dengan pencarian.
                  </td>
                </tr>
              ) : (
                filtered.map((ws) => {
                  const isBusy = busyId === ws.workspaceId;
                  return (
                    <tr key={ws.workspaceId} className="hover:bg-[#F6FBFA]">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-[#0F292E]">{ws.workspaceName}</p>
                        <p className="text-xs text-[#4E6B6E]">
                          {ws.ownerEmail ?? '-'} · Daftar {formatBusinessDateTime(ws.createdAt)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-center tabular-nums text-[#0F292E]">
                        {ws.usage.partners}
                      </td>
                      <td className="px-3 py-3 text-center tabular-nums text-[#0F292E]">
                        {ws.usage.products}
                      </td>
                      <td className="px-3 py-3 text-center tabular-nums text-[#0F292E]">
                        {ws.usage.consignments}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {ws.plan === 'PRO' ? (
                          <Badge tone="primary" showIcon={false}>
                            <Crown className="mr-1 inline h-3 w-3" aria-hidden="true" />
                            Pro
                          </Badge>
                        ) : (
                          <Badge tone="neutral" showIcon={false}>
                            Gratis
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        {ws.plan === 'FREE' ? (
                          <Button
                            size="sm"
                            disabled={isBusy}
                            onClick={() => handleTogglePlan(ws, 'PRO')}
                          >
                            {isBusy ? 'Menyimpan...' : 'Aktifkan Pro'}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={isBusy}
                            onClick={() => handleTogglePlan(ws, 'FREE')}
                          >
                            {isBusy ? 'Menyimpan...' : 'Set Gratis'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
