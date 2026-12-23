import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PartnerAuthForm } from '@/components/portal/partner-auth-form';
import { getCurrentPartnerSession } from '@/modules/partners/infrastructure/partner-session-cookie';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Masuk Portal Toko Mitra',
};

export default async function PartnerLoginPage() {
  const { account } = await getCurrentPartnerSession();
  if (account) {
    redirect('/mitra');
  }
  return <PartnerAuthForm mode="login" />;
}
