import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { submitLinkedPartnerReturn } from '@/modules/partners/application/partner-account-service';
import { portalReturnSchema } from '@/modules/partners/application/portal-service';
import { requireApiPartnerAccount } from '@/modules/partners/infrastructure/partner-session-cookie';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ partnerId: string }> }
) {
  try {
    const { db, account } = await requireApiPartnerAccount();
    const { partnerId } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(portalReturnSchema, body);
    const created = await submitLinkedPartnerReturn(db, account.id, partnerId, input);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
