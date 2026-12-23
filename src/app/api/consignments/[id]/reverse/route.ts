import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { reverseConsignment } from '@/modules/consignments/application/consignment-service';
import { reverseConsignmentSchema } from '@/modules/consignments/domain/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(reverseConsignmentSchema, body);
    const detail = await reverseConsignment(db, workspaceId, user.id, id, input);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonError(error);
  }
}
