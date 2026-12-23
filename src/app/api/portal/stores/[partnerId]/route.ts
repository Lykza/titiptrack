import { NextRequest, NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import {
  getLinkedPartnerPortalView,
  unlinkPartnerStore,
} from '@/modules/partners/application/partner-account-service';
import { requireApiPartnerAccount } from '@/modules/partners/infrastructure/partner-session-cookie';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ partnerId: string }> }
) {
  try {
    const { db, account } = await requireApiPartnerAccount();
    const { partnerId } = await context.params;
    const data = await getLinkedPartnerPortalView(db, account.id, partnerId);
    return NextResponse.json({ portal: data });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ partnerId: string }> }
) {
  try {
    const { db, account } = await requireApiPartnerAccount();
    const { partnerId } = await context.params;
    await unlinkPartnerStore(db, account.id, partnerId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
