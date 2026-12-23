import { NextRequest, NextResponse } from 'next/server';
import { getReadyDb } from '@/db';
import { jsonError, parseWithSchema } from '@/lib/http';
import {
  portalReconciliationSchema,
  submitPartnerPortalReconciliation,
} from '@/modules/partners/application/portal-service';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const db = await getReadyDb();
    const { token } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(portalReconciliationSchema, body);
    const reconciliation = await submitPartnerPortalReconciliation(db, token, input);
    return NextResponse.json({ reconciliation }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
