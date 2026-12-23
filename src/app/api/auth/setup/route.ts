import { NextRequest, NextResponse } from 'next/server';
import { getReadyDb } from '@/db';
import { jsonError, parseWithSchema } from '@/lib/http';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import { setupAdminSchema } from '@/modules/auth/domain/validation';
import { setSessionCookie } from '@/modules/auth/infrastructure/session-cookie';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(setupAdminSchema, body);
    const db = await getReadyDb();
    const result = await setupFirstAdmin(db, input);

    const response = NextResponse.json({ user: result.user }, { status: 201 });
    setSessionCookie(response, result.rawToken, result.expiresAt);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
