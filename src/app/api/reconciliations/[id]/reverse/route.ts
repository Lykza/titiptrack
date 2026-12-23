import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { reverseReconciliation } from '@/modules/reconciliations/application/reconciliation-service';
import { reverseReconciliationSchema } from '@/modules/reconciliations/domain/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(reverseReconciliationSchema, body);
    const detail = await reverseReconciliation(db, workspaceId, user.id, id, input);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonError(error);
  }
}
