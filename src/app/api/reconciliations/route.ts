import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { parseIsoDateParam } from '@/lib/pagination';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  createReconciliation,
  listReconciliations,
  type ReconciliationStatus,
} from '@/modules/reconciliations/application/reconciliation-service';
import { createReconciliationSchema } from '@/modules/reconciliations/domain/validation';

const allowedStatuses = new Set(['ALL', 'DRAFT', 'FINAL', 'CANCELLED', 'REVERSED']);

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const partnerId = request.nextUrl.searchParams.get('partnerId') ?? undefined;
    const rawStatus = request.nextUrl.searchParams.get('status') ?? 'ALL';
    const status = (allowedStatuses.has(rawStatus) ? rawStatus : 'ALL') as
      | 'ALL'
      | ReconciliationStatus;

    const dateFrom = parseIsoDateParam(request.nextUrl.searchParams.get('dateFrom'));
    const dateTo = parseIsoDateParam(request.nextUrl.searchParams.get('dateTo'));

    const reconciliations = await listReconciliations(db, workspaceId, { partnerId, status, dateFrom, dateTo });
    return NextResponse.json({ reconciliations });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(createReconciliationSchema, body);
    const detail = await createReconciliation(db, workspaceId, user.id, input);
    return NextResponse.json(detail, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
