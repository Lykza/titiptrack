import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { voidInvoice } from '@/modules/finance/application/invoice-service';
import { voidInvoiceSchema } from '@/modules/finance/domain/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(voidInvoiceSchema, body);
    const detail = await voidInvoice(db, workspaceId, user.id, id, input);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonError(error);
  }
}
