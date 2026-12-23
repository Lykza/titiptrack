import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { cancelReturnInTransit } from '@/modules/returns/application/return-service';
import { cancelReturnSchema } from '@/modules/returns/domain/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(cancelReturnSchema, body);
    const record = await cancelReturnInTransit(db, workspaceId, user.id, id, input.reason);
    return NextResponse.json({ returnRecord: record });
  } catch (error) {
    return jsonError(error);
  }
}
