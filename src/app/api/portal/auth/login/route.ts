import { NextRequest, NextResponse } from 'next/server';
import { getReadyDb } from '@/db';
import { UnauthorizedError } from '@/lib/errors';
import { jsonError, parseWithSchema } from '@/lib/http';
import {
  assertLoginAllowed,
  buildLoginRateLimitKey,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from '@/modules/auth/infrastructure/login-rate-limit';
import {
  loginPartnerAccount,
  partnerLoginSchema,
} from '@/modules/partners/application/partner-account-service';
import { setPartnerSessionCookie } from '@/modules/partners/infrastructure/partner-session-cookie';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(partnerLoginSchema, body);
    const rateKey = buildLoginRateLimitKey(request, `partner:${input.email}`);
    assertLoginAllowed(rateKey);

    const db = await getReadyDb();
    let result;
    try {
      result = await loginPartnerAccount(db, input);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        recordFailedLoginAttempt(rateKey);
      }
      throw err;
    }

    clearLoginRateLimit(rateKey);
    const response = NextResponse.json({ account: result.account }, { status: 200 });
    setPartnerSessionCookie(response, result.rawToken, result.expiresAt);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
