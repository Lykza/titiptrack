import { NextRequest, NextResponse } from 'next/server';
import { getReadyDb } from '@/db';
import { UnauthorizedError } from '@/lib/errors';
import { jsonError, parseWithSchema } from '@/lib/http';
import { loginAdmin } from '@/modules/auth/application/auth-service';
import { loginSchema } from '@/modules/auth/domain/validation';
import {
  assertLoginAllowed,
  buildLoginRateLimitKey,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from '@/modules/auth/infrastructure/login-rate-limit';
import { setSessionCookie } from '@/modules/auth/infrastructure/session-cookie';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(loginSchema, body);
    const rateKey = buildLoginRateLimitKey(request, input.email);
    assertLoginAllowed(rateKey);

    const db = await getReadyDb();
    let result;
    try {
      result = await loginAdmin(db, input);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        recordFailedLoginAttempt(rateKey);
      }
      throw err;
    }

    clearLoginRateLimit(rateKey);
    const response = NextResponse.json({ user: result.user }, { status: 200 });
    setSessionCookie(response, result.rawToken, result.expiresAt);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
