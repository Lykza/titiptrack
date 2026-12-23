import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getWorkspacePlanSummary } from '@/modules/plans/application/plan-service';

export async function GET() {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const summary = await getWorkspacePlanSummary(db, workspaceId);
    return NextResponse.json({ summary });
  } catch (error) {
    return jsonError(error);
  }
}
