import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { logoutSession } from '@/modules/auth/application/auth-service';
import {
  clearSessionCookie,
  getCurrentSession,
} from '@/modules/auth/infrastructure/session-cookie';

export async function POST() {
  try {
    const { db, rawToken } = await getCurrentSession();
    if (rawToken) {
      await logoutSession(db, rawToken);
    }
    const response = NextResponse.json({ success: true });
    clearSessionCookie(response);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
