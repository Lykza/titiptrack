import type { Metadata } from 'next';
import { AdminPlansManager } from '@/components/admin/admin-plans-manager';
import { requireSuperAdminPage } from '@/modules/auth/infrastructure/session-cookie';
import { listAllWorkspacesForSuperAdmin } from '@/modules/plans/application/plan-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Kelola Paket Pengguna' };

export default async function AdminPlansPage() {
  const { db } = await requireSuperAdminPage();
  const workspaces = await listAllWorkspacesForSuperAdmin(db);

  return <AdminPlansManager initialWorkspaces={workspaces} />;
}
