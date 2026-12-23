import type { Metadata } from 'next';
import { BackupRestoreCard } from '@/components/master/backup-restore-card';
import { BusinessProfileForm } from '@/components/master/business-profile-form';
import { ChangePasswordCard } from '@/components/master/change-password-card';
import { requirePageAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getBusinessProfile } from '@/modules/business-profile/application/business-profile-service';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Pengaturan Usaha' };

export default async function BusinessSettingsPage() {
  const { db, workspaceId } = await requirePageAdmin();
  const profile = await getBusinessProfile(db, workspaceId);

  return (
    <div className="space-y-6">
      <BusinessProfileForm initialProfile={profile} />
      <ChangePasswordCard />
      <BackupRestoreCard />
    </div>
  );
}
