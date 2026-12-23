import { NextRequest, NextResponse } from 'next/server';
import { UnauthorizedError } from '@/lib/errors';
import { jsonError, parseWithSchema } from '@/lib/http';
import { changeAdminPassword } from '@/modules/auth/application/auth-service';
import { changePasswordSchema } from '@/modules/auth/domain/validation';
import { getCurrentSession } from '@/modules/auth/infrastructure/session-cookie';

export async function POST(request: NextRequest) {
  try {
    const { db, user, rawToken } = await getCurrentSession();
    if (!user || !rawToken) {
      throw new UnauthorizedError();
    }

    const body = await request.json().catch(() => null);
    const input = parseWithSchema(changePasswordSchema, body);
    await changeAdminPassword(db, user.id, rawToken, input);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
