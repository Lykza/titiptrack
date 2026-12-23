import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { NextResponse } from 'next/server';
import { getReadyDb, type AppDatabase } from '@/db';
import { getAppEnv } from '@/lib/env';
import { UnauthorizedError } from '@/lib/errors';
import {
  getPartnerAccountSessionUser,
  type PartnerAccountUser,
} from '../application/partner-account-service';

export const PARTNER_SESSION_COOKIE_NAME = 'titiptrack_partner_session';

export function setPartnerSessionCookie(
  response: NextResponse,
  rawToken: string,
  expiresAt: string
): void {
  const env = getAppEnv();
  response.cookies.set(PARTNER_SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
    expires: new Date(expiresAt),
  });
}

export function clearPartnerSessionCookie(response: NextResponse): void {
  const env = getAppEnv();
  response.cookies.set(PARTNER_SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
    maxAge: 0,
  });
}

export const getCurrentPartnerSession = cache(async (): Promise<{
  db: AppDatabase;
  account: PartnerAccountUser | null;
  rawToken: string | null;
}> => {
  const db = await getReadyDb();
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(PARTNER_SESSION_COOKIE_NAME)?.value ?? null;
  if (!rawToken) {
    return { db, account: null, rawToken: null };
  }
  const account = await getPartnerAccountSessionUser(db, rawToken);
  return { db, account, rawToken };
});

export async function requireApiPartnerAccount(): Promise<{
  db: AppDatabase;
  account: PartnerAccountUser;
}> {
  const { db, account } = await getCurrentPartnerSession();
  if (!account) {
    throw new UnauthorizedError('Silakan masuk ke akun Toko Mitra terlebih dahulu.');
  }
  return { db, account };
}

export const requirePagePartnerAccount = cache(async (): Promise<{
  db: AppDatabase;
  account: PartnerAccountUser;
}> => {
  const { db, account } = await getCurrentPartnerSession();
  if (!account) {
    redirect('/mitra/login');
  }
  return { db, account };
});
