'use client';

import * as React from 'react';
import { KeyRound } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export function ChangePasswordCard() {
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: 'success' | 'danger';
    message: string;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setFieldErrors({});
    setSaving(true);

    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setFeedback({
          tone: 'danger',
          message: data?.error?.message || 'Gagal mengganti kata sandi.',
        });
        setFieldErrors(data?.error?.fieldErrors || {});
        return;
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({
        tone: 'success',
        message: 'Kata sandi admin berhasil diperbarui. Sesi di perangkat lain telah dicabut.',
      });
    } catch {
      setFeedback({ tone: 'danger', message: 'Koneksi gagal saat mengganti kata sandi.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title="Keamanan Akun Admin"
      description="Ubah kata sandi login admin. Mengganti kata sandi akan mencabut sesi aktif di perangkat lain."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}

        <div className="grid gap-4 md:grid-cols-3">
          <Input
            label="Kata Sandi Saat Ini"
            type="password"
            required
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            error={fieldErrors.currentPassword?.[0]}
          />
          <Input
            label="Kata Sandi Baru"
            type="password"
            required
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            helperText="Minimal 8 karakter."
            error={fieldErrors.newPassword?.[0]}
          />
          <Input
            label="Konfirmasi Kata Sandi Baru"
            type="password"
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={fieldErrors.confirmPassword?.[0]}
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="secondary" loading={saving}>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>Simpan Kata Sandi Baru</span>
          </Button>
        </div>
      </form>
    </Card>
  );
}
