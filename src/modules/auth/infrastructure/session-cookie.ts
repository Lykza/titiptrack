import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextResponse } from 'next/server';
import { getReadyDb, type AppDatabase } from '@/db';
import { getAppEnv } from '@/lib/env';
import { UnauthorizedError } from '@/lib/errors';
import {
  getSessionUser,
  hasAnyUsers,
  type AuthUser,
} from '../application/auth-service';

export const SESSION_COOKIE_NAME = 'titiptrack_session';

export function setSessionCookie(
  response: NextResponse,
  rawToken: string,
  expiresAt: string
): void {
  const env = getAppEnv();
  response.cookies.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
    expires: new Date(expiresAt),
  });
}

export function clearSessionCookie(response: NextResponse): void {
  const env = getAppEnv();
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
    maxAge: 0,
  });
}

export const getCurrentSession = cache(async (): Promise<{
  db: AppDatabase;
  user: AuthUser | null;
  rawToken: string | null;
}> => {
  const db = await getReadyDb();
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
  if (!rawToken) {
    return { db, user: null, rawToken: null };
  }
  const user = await getSessionUser(db, rawToken);
  return { db, user, rawToken };
});

/** Server-side API guard that rejects unauthenticated requests with HTTP 401. */
export async function requireApiAdmin(): Promise<{
  db: AppDatabase;
  user: AuthUser;
  workspaceId: string;
}> {
  const { db, user } = await getCurrentSession();
  if (!user) {
    throw new UnauthorizedError();
  }
  return { db, user, workspaceId: user.workspaceId };
}

/** Server Component guard that routes first-time users to /setup or unauthenticated users to /login. */
export const requirePageAdmin = cache(async (): Promise<{
  db: AppDatabase;
  user: AuthUser;
  workspaceId: string;
}> => {
  const { db, user } = await getCurrentSession();
  if (user) {
    return { db, user, workspaceId: user.workspaceId };
  }
  const initialized = await hasAnyUsers(db);
  redirect(initialized ? '/login' : '/setup');
});
