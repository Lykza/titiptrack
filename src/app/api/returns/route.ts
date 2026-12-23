import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  listReturns,
  reportStandaloneReturn,
  type ReturnStatus,
} from '@/modules/returns/application/return-service';
import { createReturnRecordSchema } from '@/modules/returns/domain/validation';

const allowedStatuses = new Set(['ALL', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED']);

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const partnerId = request.nextUrl.searchParams.get('partnerId') ?? undefined;
    const rawStatus = request.nextUrl.searchParams.get('status') ?? 'ALL';
    const status = (allowedStatuses.has(rawStatus) ? rawStatus : 'ALL') as
      | 'ALL'
      | ReturnStatus;

    const returns = await listReturns(db, workspaceId, { partnerId, status });
    return NextResponse.json({ returns });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(createReturnRecordSchema, body);
    const record = await reportStandaloneReturn(db, workspaceId, user.id, input);
    return NextResponse.json({ returnRecord: record }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
