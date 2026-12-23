import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { reversePayment } from '@/modules/finance/application/payment-service';
import { reversePaymentSchema } from '@/modules/finance/domain/validation';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(reversePaymentSchema, body);
    const payment = await reversePayment(db, workspaceId, user.id, id, input);
    return NextResponse.json({ payment });
  } catch (error) {
    return jsonError(error);
  }
}
