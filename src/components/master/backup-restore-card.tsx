'use client';

import * as React from 'react';
import { AlertTriangle, DatabaseBackup, Download, Upload } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import type { RestoreSummary } from '@/modules/backup/application/backup-service';

export function BackupRestoreCard() {
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [downloading, setDownloading] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);
  const [pendingFile, setPendingFile] = React.useState<{
    name: string;
    content: string;
  } | null>(null);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);

  async function handleExport() {
    setDownloading(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/backup/export');
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setFeedback({
          tone: 'danger',
          message: data?.error?.message || 'Gagal mengekspor backup data.',
        });
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const disposition = res.headers.get('content-disposition') ?? '';
      const match = /filename="([^"]+)"/.exec(disposition);
      const fileName = match?.[1] || 'titiptrack-backup.json';

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setFeedback({
        tone: 'success',
        message: `Backup ${fileName} berhasil diunduh.`,
      });
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat mengekspor backup.' });
    } finally {
      setDownloading(false);
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);

    try {
      const text = await file.text();
      setPendingFile({ name: file.name, content: text });
    } catch {
      setFeedback({ tone: 'danger', message: 'Gagal membaca berkas backup.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleConfirmRestore() {
    if (!pendingFile) return;
    setRestoring(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: pendingFile.content,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data?.error?.message || 'Validasi atau pemulihan backup gagal.',
        });
        setPendingFile(null);
        return;
      }

      const summary = data.summary as RestoreSummary;
      setPendingFile(null);
      setFeedback({
        tone: 'success',
        message: `Data berhasil dipulihkan (${summary.counts.products} produk, ${summary.counts.partners} mitra, ${summary.counts.consignments} penitipan, ${summary.counts.reconciliations} rekonsiliasi, ${summary.counts.invoices} tagihan).`,
      });
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat memulihkan backup.' });
    } finally {
      setRestoring(false);
    }
  }

  return (
    <Card
      title="Backup &amp; Restore Data"
      description="Unduh cadangan seluruh data transaksi (termasuk checksum SHA-256) atau pulihkan data dari berkas backup."
    >
      <div className="space-y-4">
        {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" loading={downloading} onClick={handleExport}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Unduh Backup Data (JSON)</span>
          </Button>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            id="backup-restore-input"
            onChange={handleFileSelected}
          />
          <Button
            variant="secondary"
            disabled={restoring}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Pulihkan dari Backup...</span>
          </Button>
        </div>

        <p className="text-xs text-[#475569]">
          Catatan: Berkas PDF dan gambar logo disimpan di folder penyimpanan lokal (`storage/`).
          Cadangkan folder tersebut bersama berkas JSON ini bila berpindah server.
        </p>
      </div>

      <Dialog
        open={Boolean(pendingFile)}
        onClose={() => setPendingFile(null)}
        title="Konfirmasi Pemulihan Data (Restore)"
        description="Sistem akan memvalidasi checksum SHA-256 dan integritas relasi sebelum menimpa data aktif."
        footer={
          <>
            <Button variant="secondary" onClick={() => setPendingFile(null)} disabled={restoring}>
              Batal
            </Button>
            <Button variant="destructive" loading={restoring} onClick={handleConfirmRestore}>
              <DatabaseBackup className="h-4 w-4" aria-hidden="true" />
              <span>Ya, Pulihkan Data</span>
            </Button>
          </>
        }
      >
        {pendingFile && (
          <div className="space-y-3 text-sm">
            <Alert tone="warning" title="Perhatian">
              Seluruh data master, stok, rekonsiliasi, tagihan, dan pembayaran yang aktif saat ini
              akan diganti dengan isi berkas <strong>{pendingFile.name}</strong>. Akun admin Anda
              tetap dipertahankan.
            </Alert>
            <div className="flex items-center gap-2 text-xs text-[#475569]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" aria-hidden="true" />
              <span>Disarankan mengunduh backup kondisi terbaru terlebih dahulu sebelum restore.</span>
            </div>
          </div>
        )}
      </Dialog>
    </Card>
  );
}
