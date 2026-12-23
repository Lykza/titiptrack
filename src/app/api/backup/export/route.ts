import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { exportBackupBundle } from '@/modules/backup/application/backup-service';

export async function GET() {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const bundle = await exportBackupBundle(db, workspaceId, user.id);
    const stamp = bundle.exportedAt.slice(0, 16).replace(/[:T-]/g, '');
    const json = JSON.stringify(bundle, null, 2);

    return new NextResponse(json, {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="titiptrack-backup-${stamp}.json"`,
        'Cache-Control': 'private, no-store, max-age=0',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
