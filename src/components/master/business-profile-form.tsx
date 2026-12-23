'use client';

import * as React from 'react';
import { Building2, Trash2, Upload } from 'lucide-react';
import type { BusinessProfileView } from '@/modules/business-profile/application/business-profile-service';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

interface BusinessProfileFormProps {
  initialProfile: BusinessProfileView;
}

export function BusinessProfileForm({ initialProfile }: BusinessProfileFormProps) {
  const [profile, setProfile] = React.useState<BusinessProfileView>(initialProfile);
  const [businessName, setBusinessName] = React.useState(initialProfile.businessName);
  const [address, setAddress] = React.useState(initialProfile.address);
  const [phone, setPhone] = React.useState(initialProfile.phone);
  const [timezone, setTimezone] = React.useState(initialProfile.timezone || 'Asia/Makassar');
  const [invoiceFooterNote, setInvoiceFooterNote] = React.useState(initialProfile.invoiceFooterNote);
  const [saving, setSaving] = React.useState(false);
  const [uploadingLogo, setUploadingLogo] = React.useState(false);
  const [logoVersion, setLogoVersion] = React.useState(0);
  const [feedback, setFeedback] = React.useState<{ tone: 'success' | 'danger'; message: string } | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setFieldErrors({});
    setSaving(true);

    try {
      const res = await fetch('/api/business-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          address,
          phone,
          timezone,
          invoiceFooterNote,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({ tone: 'danger', message: data?.error?.message || 'Gagal menyimpan profil.' });
        setFieldErrors(data?.error?.fieldErrors || {});
        return;
      }
      setProfile(data.profile);
      setFeedback({ tone: 'success', message: 'Profil usaha berhasil disimpan.' });
    } catch {
      setFeedback({ tone: 'danger', message: 'Gagal menghubungi server.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleLogoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setUploadingLogo(true);

    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch('/api/business-profile/logo', {
        method: 'POST',
        body,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({ tone: 'danger', message: data?.error?.message || 'Gagal mengunggah logo.' });
        return;
      }
      setProfile(data.profile);
      setLogoVersion((v) => v + 1);
      setFeedback({ tone: 'success', message: 'Logo usaha berhasil diperbarui.' });
    } catch {
      setFeedback({ tone: 'danger', message: 'Gagal menghubungi server saat mengunggah logo.' });
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleRemoveLogo() {
    setFeedback(null);
    setUploadingLogo(true);
    try {
      const res = await fetch('/api/business-profile/logo', { method: 'DELETE' });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({ tone: 'danger', message: data?.error?.message || 'Gagal menghapus logo.' });
        return;
      }
      setProfile(data.profile);
      setFeedback({ tone: 'success', message: 'Logo usaha dihapus.' });
    } catch {
      setFeedback({ tone: 'danger', message: 'Gagal menghubungi server saat menghapus logo.' });
    } finally {
      setUploadingLogo(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#0F172A]">Pengaturan Profil Usaha</h1>
      </div>

      {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <Card title="Identitas &amp; Pengaturan Dokumen">
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Nama Usaha"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              error={fieldErrors.businessName?.[0]}
              placeholder="Contoh: UMKM Cemilan Nusantara"
              required
            />
            <Input
              label="Nomor Telepon / Kontak"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={fieldErrors.phone?.[0]}
              placeholder="0812-3456-7890"
            />
            <Input
              label="Alamat Usaha"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              error={fieldErrors.address?.[0]}
              placeholder="Jl. Ahmad Yani No. 10, Makassar"
            />
            <Select
              label="Zona Waktu Tampilan"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              options={[
                { value: 'Asia/Makassar', label: 'Asia/Makassar (WITA / UTC+8)' },
                { value: 'Asia/Jakarta', label: 'Asia/Jakarta (WIB / UTC+7)' },
                { value: 'Asia/Jayapura', label: 'Asia/Jayapura (WIT / UTC+9)' },
              ]}
              error={fieldErrors.timezone?.[0]}
            />
            <Input
              label="Catatan Footer Tagihan (Opsional)"
              value={invoiceFooterNote}
              onChange={(e) => setInvoiceFooterNote(e.target.value)}
              error={fieldErrors.invoiceFooterNote?.[0]}
              placeholder="Contoh: Pembayaran transfer ke BCA 1234567890 a.n. Usaha Anda"
            />
            <div className="flex justify-end pt-2">
              <Button type="submit" variant="primary" loading={saving}>
                Simpan Profil Usaha
              </Button>
            </div>
          </form>
        </Card>

        <Card title="Logo Usaha" description="Format PNG, JPEG, atau WebP (maks. 512 KB).">
          <div className="space-y-4">
            <div className="flex h-36 items-center justify-center rounded-md border border-dashed border-[#E2E8F0] bg-[#F8FAFC] p-4">
              {profile.logoPath ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={`/api/business-profile/logo?v=${logoVersion}`}
                  alt="Logo Usaha"
                  className="max-h-28 max-w-full object-contain"
                />
              ) : (
                <div className="text-center text-xs text-[#94A3B8]">
                  <Building2 className="mx-auto mb-1.5 h-6 w-6" aria-hidden="true" />
                  <span>Belum ada logo</span>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              id="business-logo-input"
              onChange={handleLogoChange}
            />

            <div className="flex flex-col gap-2">
              <Button
                variant="secondary"
                loading={uploadingLogo}
                disabled={!profile.id}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>{profile.logoPath ? 'Ganti Logo' : 'Unggah Logo'}</span>
              </Button>
              {!profile.id && (
                <p className="text-xs text-[#475569]">
                  Simpan nama usaha terlebih dahulu sebelum mengunggah logo.
                </p>
              )}
              {profile.logoPath && (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={uploadingLogo}
                  onClick={handleRemoveLogo}
                  className="text-[#DC2626] hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Hapus Logo</span>
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
