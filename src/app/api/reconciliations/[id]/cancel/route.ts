import { NextRequest, NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { cancelDraftReconciliation } from '@/modules/reconciliations/application/reconciliation-service';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const detail = await cancelDraftReconciliation(db, workspaceId, user.id, id);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonError(error);
  }
}
