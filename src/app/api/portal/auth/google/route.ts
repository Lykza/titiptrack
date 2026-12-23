import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getReadyDb } from '@/db';
import { getAppEnv } from '@/lib/env';
import { ForbiddenError, UnauthorizedError } from '@/lib/errors';
import { jsonError, parseWithSchema } from '@/lib/http';
import { verifyFirebaseIdToken } from '@/modules/auth/infrastructure/firebase-id-token';
import {
  assertLoginAllowed,
  buildLoginRateLimitKey,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
} from '@/modules/auth/infrastructure/login-rate-limit';
import { loginOrProvisionGooglePartnerAccount } from '@/modules/partners/application/partner-account-service';
import { setPartnerSessionCookie } from '@/modules/partners/infrastructure/partner-session-cookie';

const googleLoginSchema = z.object({
  idToken: z.string().trim().min(20, 'Token Google tidak valid.'),
});

export async function POST(request: NextRequest) {
  const rateKey = buildLoginRateLimitKey(request, 'partner-google-oauth');
  try {
    assertLoginAllowed(rateKey);
    const body = await request.json().catch(() => null);
    const { idToken } = parseWithSchema(googleLoginSchema, body);

    const env = getAppEnv();
    if (!env.firebaseProjectId) {
      return NextResponse.json(
        {
          error: {
            code: 'GOOGLE_AUTH_NOT_CONFIGURED',
            message: 'Login Google belum dikonfigurasi pada server.',
          },
        },
        { status: 503 }
      );
    }

    const verified = await verifyFirebaseIdToken(idToken, {
      projectId: env.firebaseProjectId,
    });

    const db = await getReadyDb();
    const result = await loginOrProvisionGooglePartnerAccount(db, {
      email: verified.email,
      name: verified.name,
    });

    clearLoginRateLimit(rateKey);
    const response = NextResponse.json({ account: result.account }, { status: 200 });
    setPartnerSessionCookie(response, result.rawToken, result.expiresAt);
    return response;
  } catch (error) {
    if (error instanceof UnauthorizedError || error instanceof ForbiddenError) {
      recordFailedLoginAttempt(rateKey);
    }
    return jsonError(error);
  }
}
