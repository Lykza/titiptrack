'use client';

import * as React from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { PartnerAgreementRecord } from '@/db/schema';

interface PartnerOption {
  id: string;
  name: string;
}

interface AgreementVersionDialogProps {
  open: boolean;
  onClose: () => void;
  partners: PartnerOption[];
  fixedPartnerId?: string;
  latestAgreement?: PartnerAgreementRecord | null;
  onSuccess: () => void | Promise<void>;
}

function todayWitaIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function AgreementVersionForm({
  onClose,
  partners,
  fixedPartnerId,
  latestAgreement,
  onSuccess,
}: Omit<AgreementVersionDialogProps, 'open'>) {
  const [partnerId, setPartnerId] = React.useState(fixedPartnerId || partners[0]?.id || '');
  const [effectiveFrom, setEffectiveFrom] = React.useState(() => todayWitaIso());
  const [effectiveUntil, setEffectiveUntil] = React.useState('');
  const [paymentMode, setPaymentMode] = React.useState<'PER_RECONCILIATION' | 'COMBINED'>(
    latestAgreement?.paymentMode || 'PER_RECONCILIATION'
  );
  const [returnTerms, setReturnTerms] = React.useState(latestAgreement?.returnTerms || '');
  const [damageResponsibility, setDamageResponsibility] = React.useState<'PARTNER' | 'PRODUCER'>(
    latestAgreement?.damageResponsibility || 'PRODUCER'
  );
  const [damageChargeValue, setDamageChargeValue] = React.useState(
    latestAgreement?.damageChargeValue != null ? String(latestAgreement.damageChargeValue) : ''
  );
  const [lossResponsibility, setLossResponsibility] = React.useState<'PARTNER' | 'PRODUCER'>(
    latestAgreement?.lossResponsibility || 'PARTNER'
  );
  const [lossChargeValue, setLossChargeValue] = React.useState(
    latestAgreement?.lossChargeValue != null ? String(latestAgreement.lossChargeValue) : ''
  );
  const [notes, setNotes] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [saving, setSaving] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSaving(true);

    try {
      const payload = {
        partnerId,
        effectiveFrom,
        effectiveUntil: effectiveUntil || null,
        paymentMode,
        returnTerms,
        damageResponsibility,
        lossResponsibility,
        damageChargeValue:
          damageResponsibility === 'PARTNER' && damageChargeValue !== ''
            ? Number(damageChargeValue)
            : null,
        lossChargeValue:
          lossResponsibility === 'PARTNER' && lossChargeValue !== ''
            ? Number(lossChargeValue)
            : null,
        notes,
      };

      const res = await fetch('/api/agreements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => null);

      if (!res.ok) {
        setError(data?.error?.message || 'Gagal menyimpan versi kesepakatan.');
        setFieldErrors(data?.error?.fieldErrors || {});
        return;
      }

      await onSuccess();
      onClose();
    } catch {
      setError('Gagal menghubungi server. Periksa koneksi Anda.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
      {error && <Alert tone="danger">{error}</Alert>}

      {!fixedPartnerId && (
        <Select
          label="Toko Mitra"
          value={partnerId}
          onChange={(e) => setPartnerId(e.target.value)}
          options={partners.map((p) => ({ value: p.id, label: p.name }))}
          error={fieldErrors.partnerId?.[0]}
          required
        />
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Berlaku Mulai"
          type="date"
          value={effectiveFrom}
          onChange={(e) => setEffectiveFrom(e.target.value)}
          error={fieldErrors.effectiveFrom?.[0]}
          required
        />
        <Input
          label="Berlaku Sampai (Opsional)"
          type="date"
          value={effectiveUntil}
          onChange={(e) => setEffectiveUntil(e.target.value)}
          error={fieldErrors.effectiveUntil?.[0]}
        />
      </div>

      <Select
        label="Pola Pembayaran"
        value={paymentMode}
        onChange={(e) =>
          setPaymentMode(e.target.value as 'PER_RECONCILIATION' | 'COMBINED')
        }
        options={[
          { value: 'PER_RECONCILIATION', label: 'Per Rekonsiliasi' },
          { value: 'COMBINED', label: 'Gabungan Beberapa Rekonsiliasi' },
        ]}
        error={fieldErrors.paymentMode?.[0]}
        required
      />

      <Input
        label="Ketentuan Retur"
        value={returnTerms}
        onChange={(e) => setReturnTerms(e.target.value)}
        error={fieldErrors.returnTerms?.[0]}
        placeholder="Contoh: Retur maksimal 7 hari sebelum kedaluwarsa"
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Tanggung Jawab Barang Rusak"
          value={damageResponsibility}
          onChange={(e) => setDamageResponsibility(e.target.value as 'PARTNER' | 'PRODUCER')}
          options={[
            { value: 'PRODUCER', label: 'Ditanggung Produsen' },
            { value: 'PARTNER', label: 'Ditanggung Toko Mitra' },
          ]}
        />
        {damageResponsibility === 'PARTNER' && (
          <Input
            label="Tanggungan Rusak / Unit Default (Rp)"
            type="number"
            min={0}
            step={1}
            value={damageChargeValue}
            onChange={(e) => setDamageChargeValue(e.target.value)}
            error={fieldErrors.damageChargeValue?.[0]}
            placeholder="Opsional (ikut tarif produk)"
            helperText="Kosongkan bila tarif mengikuti default per produk."
          />
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Select
          label="Tanggung Jawab Barang Hilang"
          value={lossResponsibility}
          onChange={(e) => setLossResponsibility(e.target.value as 'PARTNER' | 'PRODUCER')}
          options={[
            { value: 'PARTNER', label: 'Ditanggung Toko Mitra' },
            { value: 'PRODUCER', label: 'Ditanggung Produsen' },
          ]}
        />
        {lossResponsibility === 'PARTNER' && (
          <Input
            label="Tanggungan Hilang / Unit Default (Rp)"
            type="number"
            min={0}
            step={1}
            value={lossChargeValue}
            onChange={(e) => setLossChargeValue(e.target.value)}
            error={fieldErrors.lossChargeValue?.[0]}
            placeholder="Opsional (ikut tarif produk)"
            helperText="Kosongkan bila tarif mengikuti default per produk."
          />
        )}
      </div>

      <Input
        label="Catatan Kesepakatan (Opsional)"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        error={fieldErrors.notes?.[0]}
      />

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="secondary" onClick={onClose}>
          Batal
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          Simpan Versi Baru
        </Button>
      </div>
    </form>
  );
}

export function AgreementVersionDialog({
  open,
  onClose,
  partners,
  fixedPartnerId,
  latestAgreement,
  onSuccess,
}: AgreementVersionDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Buat Versi Kesepakatan Baru"
      description="Versi kesepakatan baru menggantikan versi aktif sebelumnya untuk transaksi berikutnya, tanpa mengubah transaksi lama."
    >
      {open && (
        <AgreementVersionForm
          onClose={onClose}
          partners={partners}
          fixedPartnerId={fixedPartnerId}
          latestAgreement={latestAgreement}
          onSuccess={onSuccess}
        />
      )}
    </Dialog>
  );
}
