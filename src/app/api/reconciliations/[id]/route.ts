import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  getReconciliationDetail,
  updateDraftReconciliation,
} from '@/modules/reconciliations/application/reconciliation-service';
import { reconciliationFormSchema } from '@/modules/reconciliations/domain/validation';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const detail = await getReconciliationDetail(db, workspaceId, id);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(reconciliationFormSchema, body);
    const detail = await updateDraftReconciliation(db, workspaceId, user.id, id, input);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonError(error);
  }
}
