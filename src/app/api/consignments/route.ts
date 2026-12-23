import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { parseIsoDateParam } from '@/lib/pagination';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  createConsignment,
  listConsignments,
  type ConsignmentStatus,
} from '@/modules/consignments/application/consignment-service';
import { createConsignmentSchema } from '@/modules/consignments/domain/validation';

const allowedStatuses = new Set(['ALL', 'DRAFT', 'CONFIRMED', 'CANCELLED', 'REVERSED']);

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const partnerId = request.nextUrl.searchParams.get('partnerId') ?? undefined;
    const rawStatus = request.nextUrl.searchParams.get('status') ?? 'ALL';
    const status = (allowedStatuses.has(rawStatus) ? rawStatus : 'ALL') as 'ALL' | ConsignmentStatus;
    const search = request.nextUrl.searchParams.get('search') ?? undefined;
    const dateFrom = parseIsoDateParam(request.nextUrl.searchParams.get('dateFrom'));
    const dateTo = parseIsoDateParam(request.nextUrl.searchParams.get('dateTo'));

    const consignments = await listConsignments(db, workspaceId, {
      partnerId,
      status,
      search,
      dateFrom,
      dateTo,
    });
    return NextResponse.json({ consignments });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(createConsignmentSchema, body);
    const detail = await createConsignment(db, workspaceId, user.id, input);
    return NextResponse.json(detail, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
