import { AppShell } from '@/components/layout/app-shell';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = await requirePageAdmin();

  return (
    <AppShell userName={user.name} userEmail={user.email}>
      {children}
    </AppShell>
  );
}
