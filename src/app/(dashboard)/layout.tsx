import { AppShell } from '@/components/layout/app-shell';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getWorkspacePlan } from '@/modules/plans/application/plan-service';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { db, user, workspaceId } = await requirePageAdmin();
  const plan = await getWorkspacePlan(db, workspaceId);

  return (
    <AppShell userName={user.name} userEmail={user.email} plan={plan}>
      {children}
    </AppShell>
  );
}
