import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  getConsignmentDetail,
  updateDraftConsignment,
} from '@/modules/consignments/application/consignment-service';
import { consignmentFormSchema } from '@/modules/consignments/domain/validation';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const detail = await getConsignmentDetail(db, workspaceId, id);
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
    const input = parseWithSchema(consignmentFormSchema, body);
    const detail = await updateDraftConsignment(db, workspaceId, user.id, id, input);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonError(error);
  }
}
