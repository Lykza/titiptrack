'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  isFirebaseClientConfigured,
  signInWithFirebaseGooglePopup,
} from '@/lib/firebase-client';

interface AuthFormProps {
  mode: 'login' | 'register' | 'setup';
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

export function AuthForm({ mode }: AuthFormProps) {
  const router = useRouter();
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [googleLoading, setGoogleLoading] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  const isSetup = mode === 'setup';
  const isRegister = mode === 'register';
  const isCreateAccount = isSetup || isRegister;
  const googleEnabled = isFirebaseClientConfigured();
  const busy = submitting || googleLoading;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setSubmitting(true);

    try {
      const endpoint = isSetup
        ? '/api/auth/setup'
        : isRegister
          ? '/api/auth/register'
          : '/api/auth/login';
      const payload = isCreateAccount ? { name, email, password } : { email, password };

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

      router.push('/');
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
      const response = await fetch('/api/auth/google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setFormError(data?.error?.message || 'Gagal masuk menggunakan akun Google.');
        return;
      }

      router.push('/');
      router.refresh();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setFormError('Popup login Google diblokir oleh browser. Izinkan popup lalu coba lagi.');
        return;
      }
      setFormError('Gagal menyelesaikan autentikasi Google. Periksa koneksi Anda.');
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_#DDF3EF_0%,_#EDF6F5_65%)] px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-[#D7E8E5] bg-white p-7 shadow-[0_10px_30px_rgba(15,118,110,0.08)]">
        <div className="mb-6 flex items-center gap-3.5 border-b border-[#E2EEEC] pb-5">
          <Image
            src="/logo-mark.png"
            alt="Logo TitipTrack"
            width={40}
            height={40}
            priority
            unoptimized
            className="h-10 w-10 shrink-0 rounded-xl"
          />
          <div>
            <h1 className="text-lg font-semibold text-[#0F292E]">
              {isSetup
                ? 'Inisialisasi Admin TitipTrack'
                : isRegister
                  ? 'Daftar Akun UMKM'
                  : 'Masuk ke TitipTrack'}
            </h1>
            <p className="text-sm text-[#4E6B6E]">
              {isSetup
                ? 'Buat akun admin utama untuk mulai mengelola konsinyasi.'
                : isRegister
                  ? 'Buat workspace konsinyasi terpisah untuk usaha Anda.'
                  : 'Sistem Manajemen Titip Jual untuk UMKM'}
            </p>
          </div>
        </div>

        {formError && (
          <Alert tone="danger" className="mb-4">
            {formError}
          </Alert>
        )}

        {googleEnabled && (
          <div className="mb-5 space-y-4">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              loading={googleLoading}
              disabled={busy}
              onClick={handleGoogleLogin}
              className="w-full"
            >
              {!googleLoading && <GoogleMark />}
              <span>Masuk dengan Google</span>
            </Button>

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-[#E2EEEC]" />
              <span className="mx-3 shrink-0 text-xs font-medium text-[#82A0A3]">
                {isCreateAccount ? 'atau daftar dengan email' : 'atau masuk dengan email'}
              </span>
              <div className="flex-grow border-t border-[#E2EEEC]" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {isCreateAccount && (
            <Input
              label="Nama Usaha / Nama Lengkap"
              name="name"
              type="text"
              autoComplete="name"
              placeholder="Contoh: Keripik Nusantara"
              value={name}
              onChange={(e) => setName(e.target.value)}
              error={fieldErrors.name?.[0]}
              disabled={busy}
              required
            />
          )}

          <Input
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="admin@usahaanda.id"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email?.[0]}
            disabled={busy}
            required
          />

          <Input
            label="Kata Sandi"
            name="password"
            type="password"
            autoComplete={isCreateAccount ? 'new-password' : 'current-password'}
            placeholder={isCreateAccount ? 'Minimal 8 karakter' : 'Masukkan kata sandi'}
            helperText={isCreateAccount ? 'Gunakan minimal 8 karakter yang kuat.' : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password?.[0]}
            disabled={busy}
            required
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            loading={submitting}
            disabled={busy}
            className="w-full"
          >
            {isSetup
              ? 'Buat Akun Admin & Masuk'
              : isRegister
                ? 'Daftar & Buat Workspace'
                : 'Masuk'}
          </Button>
        </form>

        {!isSetup && (
          <div className="mt-5 space-y-2 text-center text-xs text-[#4E6B6E]">
            <p>
              {isRegister ? (
                <>
                  Sudah punya akun UMKM?{' '}
                  <Link href="/login" className="font-semibold text-[#0D9488] hover:underline">
                    Masuk di sini
                  </Link>
                </>
              ) : (
                <>
                  Belum punya akun usaha?{' '}
                  <Link href="/register" className="font-semibold text-[#0D9488] hover:underline">
                    Daftar akun gratis
                  </Link>
                </>
              )}
            </p>
            <p className="border-t border-[#E2E8F0] pt-2">
              Anda pemilik Toko Mitra?{' '}
              <Link href="/mitra/login" className="font-semibold text-[#0F766E] hover:underline">
                Masuk / Daftar Portal Mitra
              </Link>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
