import type { Metadata } from 'next';
import { BackupRestoreCard } from '@/components/master/backup-restore-card';
import { BusinessProfileForm } from '@/components/master/business-profile-form';
import { ChangePasswordCard } from '@/components/master/change-password-card';
import { PlanStatusCard } from '@/components/master/plan-status-card';
import { getAppEnv } from '@/lib/env';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getBusinessProfile } from '@/modules/business-profile/application/business-profile-service';
import { getWorkspacePlanSummary } from '@/modules/plans/application/plan-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Pengaturan Usaha' };

export default async function BusinessSettingsPage() {
  const { db, user, workspaceId } = await requirePageAdmin();
  const [profile, planSummary] = await Promise.all([
    getBusinessProfile(db, workspaceId),
    getWorkspacePlanSummary(db, workspaceId),
  ]);
  const { supportWhatsapp } = getAppEnv();

  return (
    <div className="space-y-6">
      <PlanStatusCard
        summary={planSummary}
        userEmail={user.email}
        userName={user.name}
        supportWhatsapp={supportWhatsapp}
      />
      <BusinessProfileForm initialProfile={profile} />
      <ChangePasswordCard />
      <BackupRestoreCard />
    </div>
  );
}
