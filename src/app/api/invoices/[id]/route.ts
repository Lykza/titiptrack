import { NextRequest, NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getInvoiceDetail } from '@/modules/finance/application/invoice-service';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const detail = await getInvoiceDetail(db, workspaceId, id);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonError(error);
  }
}
