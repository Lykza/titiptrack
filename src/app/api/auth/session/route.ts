import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { hasAnyUsers } from '@/modules/auth/application/auth-service';
import { getCurrentSession } from '@/modules/auth/infrastructure/session-cookie';

export async function GET() {
  try {
    const { db, user } = await getCurrentSession();
    const initialized = await hasAnyUsers(db);
    return NextResponse.json({
      initialized,
      authenticated: Boolean(user),
      user,
    });
  } catch (error) {
    return jsonError(error);
  }
}
