import { NextRequest, NextResponse } from 'next/server';
import { getReadyDb } from '@/db';
import { jsonError } from '@/lib/http';
import { getPartnerPortalView } from '@/modules/partners/application/portal-service';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const db = await getReadyDb();
    const { token } = await context.params;
    const portal = await getPartnerPortalView(db, token);
    return NextResponse.json({ portal });
  } catch (error) {
    return jsonError(error);
  }
}
