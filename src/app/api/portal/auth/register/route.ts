import { NextRequest, NextResponse } from 'next/server';
import { getReadyDb } from '@/db';
import { jsonError, parseWithSchema } from '@/lib/http';
import {
  partnerRegisterSchema,
  registerPartnerAccount,
} from '@/modules/partners/application/partner-account-service';
import { setPartnerSessionCookie } from '@/modules/partners/infrastructure/partner-session-cookie';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(partnerRegisterSchema, body);
    const db = await getReadyDb();
    const result = await registerPartnerAccount(db, input);

    const response = NextResponse.json({ account: result.account }, { status: 201 });
    setPartnerSessionCookie(response, result.rawToken, result.expiresAt);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
