import { NextRequest, NextResponse } from 'next/server';
import { getAppEnv } from '@/lib/env';
import { ForbiddenError } from '@/lib/errors';
import { getReadyDb } from '@/db';
import { jsonError, parseWithSchema } from '@/lib/http';
import { registerUser } from '@/modules/auth/application/auth-service';
import { setupAdminSchema } from '@/modules/auth/domain/validation';
import { setSessionCookie } from '@/modules/auth/infrastructure/session-cookie';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(setupAdminSchema, body);

    const env = getAppEnv();
    if (
      env.allowedAdminEmails.length > 0 &&
      !env.allowedAdminEmails.includes(input.email.toLowerCase())
    ) {
      throw new ForbiddenError('Pendaftaran baru saat ini dibatasi oleh pengelola aplikasi.');
    }

    const db = await getReadyDb();
    const result = await registerUser(db, input);

    const response = NextResponse.json({ user: result.user }, { status: 201 });
    setSessionCookie(response, result.rawToken, result.expiresAt);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
