import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { parseIsoDateParam } from '@/lib/pagination';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  listPayments,
  recordPayment,
  type PaymentStatus,
} from '@/modules/finance/application/payment-service';
import { createPaymentSchema } from '@/modules/finance/domain/validation';

const allowedStatuses = new Set(['ALL', 'RECORDED', 'REVERSED']);

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const partnerId = request.nextUrl.searchParams.get('partnerId') ?? undefined;
    const rawStatus = request.nextUrl.searchParams.get('status') ?? 'ALL';
    const status = (allowedStatuses.has(rawStatus) ? rawStatus : 'ALL') as
      | 'ALL'
      | PaymentStatus;

    const dateFrom = parseIsoDateParam(request.nextUrl.searchParams.get('dateFrom'));
    const dateTo = parseIsoDateParam(request.nextUrl.searchParams.get('dateTo'));

    const payments = await listPayments(db, workspaceId, { partnerId, status, dateFrom, dateTo });
    return NextResponse.json({ payments });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(createPaymentSchema, body);
    const payment = await recordPayment(db, workspaceId, user.id, input);
    return NextResponse.json({ payment }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
