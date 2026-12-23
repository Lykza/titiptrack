import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { logoutPartnerAccount } from '@/modules/partners/application/partner-account-service';
import {
  clearPartnerSessionCookie,
  getCurrentPartnerSession,
} from '@/modules/partners/infrastructure/partner-session-cookie';

export async function POST() {
  try {
    const { db, rawToken } = await getCurrentPartnerSession();
    await logoutPartnerAccount(db, rawToken);
    const response = NextResponse.json({ ok: true });
    clearPartnerSessionCookie(response);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
