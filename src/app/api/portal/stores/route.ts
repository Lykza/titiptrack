import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { listLinkedPartnerStores } from '@/modules/partners/application/partner-account-service';
import { requireApiPartnerAccount } from '@/modules/partners/infrastructure/partner-session-cookie';

export async function GET() {
  try {
    const { db, account } = await requireApiPartnerAccount();
    const stores = await listLinkedPartnerStores(db, account.id);
    return NextResponse.json({ stores });
  } catch (error) {
    return jsonError(error);
  }
}
