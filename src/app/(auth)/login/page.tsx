import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth/auth-form';
import { hasAnyUsers } from '@/modules/auth/application/auth-service';
import { getCurrentSession } from '@/modules/auth/infrastructure/session-cookie';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Masuk' };

export default async function LoginPage() {
  const { db, user } = await getCurrentSession();
  if (user) {
    redirect('/');
  }
  const initialized = await hasAnyUsers(db);
  if (!initialized) {
    redirect('/setup');
  }

  return <AuthForm mode="login" />;
}
