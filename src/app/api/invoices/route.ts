import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { parseIsoDateParam } from '@/lib/pagination';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  createInvoice,
  listInvoices,
  type InvoiceStatus,
} from '@/modules/finance/application/invoice-service';
import { createInvoiceSchema } from '@/modules/finance/domain/validation';

const allowedStatuses = new Set([
  'ALL',
  'DRAFT',
  'ISSUED',
  'PARTIALLY_PAID',
  'PAID',
  'VOIDED',
]);

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const partnerId = request.nextUrl.searchParams.get('partnerId') ?? undefined;
    const rawStatus = request.nextUrl.searchParams.get('status') ?? 'ALL';
    const status = (allowedStatuses.has(rawStatus) ? rawStatus : 'ALL') as
      | 'ALL'
      | InvoiceStatus;

    const dateFrom = parseIsoDateParam(request.nextUrl.searchParams.get('dateFrom'));
    const dateTo = parseIsoDateParam(request.nextUrl.searchParams.get('dateTo'));

    const invoices = await listInvoices(db, workspaceId, { partnerId, status, dateFrom, dateTo });
    return NextResponse.json({ invoices });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(createInvoiceSchema, body);
    const detail = await createInvoice(db, workspaceId, user.id, input);
    return NextResponse.json(detail, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
