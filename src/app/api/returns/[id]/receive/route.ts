import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { receiveReturn } from '@/modules/returns/application/return-service';
import { receiveReturnSchema } from '@/modules/returns/domain/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const input = parseWithSchema(receiveReturnSchema, body);
    const record = await receiveReturn(db, workspaceId, user.id, id, input.notes);
    return NextResponse.json({ returnRecord: record });
  } catch (error) {
    return jsonError(error);
  }
}
