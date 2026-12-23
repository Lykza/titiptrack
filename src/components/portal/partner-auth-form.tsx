'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Store } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  isFirebaseClientConfigured,
  signInWithFirebaseGooglePopup,
} from '@/lib/firebase-client';

interface PartnerAuthFormProps {
  mode: 'login' | 'register';
}

function GoogleMark() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29a11.99 11.99 0 0 0 0 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function PartnerAuthForm({ mode }: PartnerAuthFormProps) {
  const router = useRouter();
  const isRegister = mode === 'register';
  const [name, setName] = React.useState('');
  const [whatsappNumber, setWhatsappNumber] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  const googleEnabled = isFirebaseClientConfigured();
  const busy = submitting || googleLoading;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const endpoint = isRegister ? '/api/portal/auth/register' : '/api/portal/auth/login';
      const payload = isRegister
        ? { name, whatsappNumber, email, password }
        : { email, password };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setFormError(data?.error?.message || 'Gagal memproses permintaan.');
        setFieldErrors(data?.error?.fieldErrors || {});
        return;
      }

      router.push('/mitra');
      router.refresh();
    } catch {
      setFormError('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setFormError(null);
    setFieldErrors({});
    setGoogleLoading(true);

    try {
      const idToken = await signInWithFirebaseGooglePopup();
      const response = await fetch('/api/portal/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setFormError(data?.error?.message || 'Login dengan Google gagal.');
        return;
      }

      router.push('/mitra');
      router.refresh();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Gagal masuk dengan Google.';
      setFormError(message);
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#EDF6F5] px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center">
          <Image
            src="/logo-mark.png"
            alt="Logo TitipTrack"
            width={48}
            height={48}
            unoptimized
            className="mb-3 h-12 w-12 rounded-xl shadow-sm"
          />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#CCFBF1] px-3 py-1 text-xs font-semibold text-[#0F766E]">
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
            Portal Toko Mitra
          </span>
          <h1 className="font-display mt-3 text-2xl font-bold text-[#0F292E]">
            {isRegister ? 'Daftar Akun Toko Mitra' : 'Masuk ke Portal Mitra'}
          </h1>
          <p className="mt-1 text-sm text-[#4E6B6E]">
            {isRegister
              ? 'Buat akun mandiri untuk memantau stok titipan, lapor penjualan, dan ajukan retur.'
              : 'Masuk untuk melihat stok titipan dan tagihan dari produsen Anda.'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#D7E8E5] bg-white p-6 shadow-sm">
          {formError && (
            <Alert tone="danger" className="mb-4">
              {formError}
            </Alert>
          )}

          {googleEnabled && (
            <div className="mb-4 space-y-3">
              <Button
                type="button"
                variant="secondary"
                className="w-full justify-center"
                disabled={busy}
                onClick={handleGoogleLogin}
              >
                <GoogleMark />
                <span>
                  {googleLoading
                    ? 'Memproses Google...'
                    : isRegister
                      ? 'Daftar dengan Google'
                      : 'Masuk dengan Google'}
                </span>
              </Button>
              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-[#E2E8F0]" />
                <span className="mx-3 shrink-0 text-xs text-[#64748B]">atau dengan email</span>
                <div className="flex-grow border-t border-[#E2E8F0]" />
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <>
                <Input
                  label="Nama Toko / Pemilik"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Toko Berkah Jaya"
                  required
                  disabled={busy}
                  error={fieldErrors.name?.[0]}
                />
                <Input
                  label="Nomor WhatsApp (Opsional)"
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="081234567890"
                  disabled={busy}
                  error={fieldErrors.whatsappNumber?.[0]}
                />
              </>
            )}

            <Input
              label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="toko@email.com"
              required
              disabled={busy}
              error={fieldErrors.email?.[0]}
            />

            <Input
              label="Kata Sandi"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isRegister ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
              required
              disabled={busy}
              error={fieldErrors.password?.[0]}
            />

            <Button type="submit" variant="primary" className="w-full justify-center" disabled={busy}>
              {submitting
                ? 'Memproses...'
                : isRegister
                  ? 'Daftar Sekarang'
                  : 'Masuk ke Portal Mitra'}
            </Button>
          </form>

          <div className="mt-5 border-t border-[#E2E8F0] pt-4 text-center text-sm text-[#4E6B6E]">
            {isRegister ? (
              <p>
                Sudah punya akun Toko Mitra?{' '}
                <Link href="/mitra/login" className="font-semibold text-[#0F766E] hover:underline">
                  Masuk di sini
                </Link>
              </p>
            ) : (
              <p>
                Belum punya akun Toko Mitra?{' '}
                <Link href="/mitra/register" className="font-semibold text-[#0F766E] hover:underline">
                  Daftar Gratis
                </Link>
              </p>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-[#64748B]">
          Anda pemilik usaha / produsen titip jual?{' '}
          <Link href="/login" className="font-medium text-[#0F766E] hover:underline">
            Masuk sebagai Produsen
          </Link>
        </p>
      </div>
    </div>
  );
}
