import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import {
  claimPartnerStoreByCode,
  partnerClaimCodeSchema,
} from '@/modules/partners/application/partner-account-service';
import { requireApiPartnerAccount } from '@/modules/partners/infrastructure/partner-session-cookie';

export async function POST(request: NextRequest) {
  try {
    const { db, account } = await requireApiPartnerAccount();
    const body = await request.json().catch(() => null);
    const { code } = parseWithSchema(partnerClaimCodeSchema, body);
    const store = await claimPartnerStoreByCode(db, account.id, code);
    return NextResponse.json({ store }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
