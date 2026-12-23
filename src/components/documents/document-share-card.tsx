'use client';

import * as React from 'react';
import { Copy, Download, ExternalLink, FileText, MessageCircle, Plus } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import type { DocumentRecord } from '@/db/schema';
import { formatBusinessDateTime } from '@/lib/date';
import { buildWhatsappDeepLink } from '@/modules/documents/domain/whatsapp-template';
import { formatWhatsappDisplay } from '@/modules/partners/domain/whatsapp';

interface DocumentShareCardProps {
  entityType: 'invoices' | 'reconciliations';
  entityId: string;
  canGeneratePdf: boolean;
  initialDocuments: DocumentRecord[];
  partnerName: string;
  partnerWhatsapp: string;
  defaultWhatsappMessage: string;
}

export function DocumentShareCard({
  entityType,
  entityId,
  canGeneratePdf,
  initialDocuments,
  partnerName,
  partnerWhatsapp,
  defaultWhatsappMessage,
}: DocumentShareCardProps) {
  const [docs, setDocs] = React.useState<DocumentRecord[]>(initialDocuments);
  const [generating, setGenerating] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger' | 'info';
    message: string;
  } | null>(null);

  const [waOpen, setWaOpen] = React.useState(false);
  const [waMessage, setWaMessage] = React.useState(defaultWhatsappMessage);
  const [copied, setCopied] = React.useState(false);

  async function handleGeneratePdf() {
    setGenerating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/documents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entityType, entityId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data?.error?.message || 'Gagal membuat dokumen PDF.',
        });
        return;
      }
      const created = data.document as DocumentRecord;
      setDocs((prev) => [created, ...prev]);
      setFeedback({
        tone: 'success',
        message: `PDF ${created.fileName} (versi ${created.version}) berhasil dibuat dan disimpan.`,
      });
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat membuat dokumen PDF.' });
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopyMessage() {
    try {
      await navigator.clipboard.writeText(waMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in insecure contexts
    }
  }

  const deepLink = buildWhatsappDeepLink(partnerWhatsapp, waMessage);

  return (
    <Card
      title="Dokumen PDF &amp; Bagikan via WhatsApp"
      description="PDF dibuat dari snapshot transaksi tersimpan. WhatsApp dibuka secara manual melalui deep link."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setWaMessage(defaultWhatsappMessage);
              setWaOpen(true);
            }}
          >
            <MessageCircle className="h-3.5 w-3.5 text-[#16A34A]" aria-hidden="true" />
            <span>Siapkan Pesan WhatsApp</span>
          </Button>
          <Button
            size="sm"
            loading={generating}
            disabled={!canGeneratePdf}
            onClick={handleGeneratePdf}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Buat PDF</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

        {!canGeneratePdf && (
          <Alert tone="warning">
            Dokumen PDF dan pengiriman hanya tersedia setelah transaksi diterbitkan/difinalisasi
            (bukan status Draft).
          </Alert>
        )}

        {docs.length === 0 ? (
          <p className="text-sm text-[#475569]">
            Belum ada dokumen PDF yang dibuat untuk transaksi ini. Klik{' '}
            <strong>Buat PDF</strong> untuk menghasilkan versi pertama.
          </p>
        ) : (
          <ul className="divide-y divide-[#E2E8F0] text-sm">
            {docs.map((doc) => (
              <li
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 py-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <FileText className="mt-0.5 h-4 w-4 text-[#0D9488]" aria-hidden="true" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[#0F172A]">{doc.fileName}</span>
                      <Badge tone="primary" showIcon={false}>
                        v{doc.version}
                      </Badge>
                    </div>
                    <p className="text-xs text-[#475569]">
                      Dibuat {formatBusinessDateTime(doc.generatedAt)} ·{' '}
                      {Math.max(1, Math.round(doc.byteSize / 1024))} KB · SHA-256{' '}
                      <span className="font-mono">{doc.checksum.slice(0, 12)}</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/documents/${doc.id}/download`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pratinjau</span>
                  </a>
                  <a
                    href={`/api/documents/${doc.id}/download?download=1`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Unduh</span>
                  </a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Dialog
        open={waOpen}
        onClose={() => setWaOpen(false)}
        title="Tinjau Pesan WhatsApp"
        description={`Tujuan: ${partnerName} (${formatWhatsappDisplay(partnerWhatsapp)})`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setWaOpen(false)}>
              Tutup
            </Button>
            <Button variant="secondary" onClick={handleCopyMessage}>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{copied ? 'Tersalin' : 'Salin Teks'}</span>
            </Button>
            <a
              href={deepLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                setFeedback({
                  tone: 'info',
                  message:
                    'WhatsApp dibuka di tab baru. Silakan tinjau, lampirkan PDF secara manual, dan kirim pesan dari WhatsApp (sistem tidak mengklaim pesan terkirim).',
                })
              }
              className="inline-flex h-9 items-center gap-2 rounded-md bg-[#16A34A] px-4 text-sm font-medium text-white hover:bg-[#15803D]"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Buka WhatsApp</span>
            </a>
          </>
        }
      >
        <div className="space-y-3">
          <Alert tone="info">
            Membuka WhatsApp hanya menyiapkan draf teks. Lampirkan berkas PDF secara manual bila
            diperlukan; aplikasi tidak mengirim otomatis dan tidak mengklaim pesan terkirim.
          </Alert>
          <div className="space-y-1.5">
            <label htmlFor="wa-message-preview" className="block text-sm font-medium text-[#0F172A]">
              Draf Pesan
            </label>
            <textarea
              id="wa-message-preview"
              rows={9}
              value={waMessage}
              onChange={(e) => setWaMessage(e.target.value)}
              className="block w-full rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-[#0F172A] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25"
            />
          </div>
        </div>
      </Dialog>
    </Card>
  );
}
