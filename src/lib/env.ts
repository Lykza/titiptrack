import path from 'node:path';

export interface AppEnv {
  databasePath: string;
  databaseUrl: string;
  databaseAuthToken?: string;
  isRemoteDatabase: boolean;
  storageDir: string;
  cookieSecure: boolean;
  appTimezone: string;
  firebaseProjectId: string | null;
  allowedAdminEmails: string[];
  superAdminEmails: string[];
  supportWhatsapp: string;
}

export function isRemoteLibsqlUrl(url: string): boolean {
  return /^(libsql|https?|wss?):\/\//i.test(url.trim());
}

export function toLibsqlUrl(databasePath: string): string {
  const trimmed = databasePath.trim();
  if (trimmed === ':memory:' || trimmed.startsWith('file:') || isRemoteLibsqlUrl(trimmed)) {
    return trimmed;
  }
  return `file:${trimmed}`;
}

export function getAppEnv(): AppEnv {
  const storageDir = path.resolve(process.cwd(), process.env.STORAGE_DIR || './storage');
  const explicitDatabaseUrl = process.env.DATABASE_URL?.trim();
  const databaseAuthToken = process.env.DATABASE_AUTH_TOKEN?.trim() || undefined;

  let databasePath: string;
  let databaseUrl: string;
  let isRemoteDatabase = false;

  if (explicitDatabaseUrl) {
    isRemoteDatabase = isRemoteLibsqlUrl(explicitDatabaseUrl);
    databaseUrl = toLibsqlUrl(explicitDatabaseUrl);
    databasePath = isRemoteDatabase ? explicitDatabaseUrl : databaseUrl;
  } else {
    const rawDbPath = process.env.DATABASE_PATH || path.join(storageDir, 'titiptrack.db');
    isRemoteDatabase = isRemoteLibsqlUrl(rawDbPath);
    databasePath =
      rawDbPath === ':memory:' || rawDbPath.startsWith('file:') || isRemoteDatabase
        ? rawDbPath
        : path.resolve(process.cwd(), rawDbPath);
    databaseUrl = toLibsqlUrl(databasePath);
  }

  const rawCookieSecure = process.env.COOKIE_SECURE?.trim().toLowerCase();
  const cookieSecure =
    rawCookieSecure === 'true'
      ? true
      : rawCookieSecure === 'false'
        ? false
        : Boolean(process.env.APP_BASE_URL?.trim().toLowerCase().startsWith('https://'));

  const firebaseProjectId =
    process.env.FIREBASE_PROJECT_ID?.trim() ||
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
    null;

  const allowedAdminEmails = (process.env.ALLOWED_ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0);

  const superAdminEmails = (process.env.SUPER_ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter((email) => email.length > 0);

  const supportWhatsapp = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || '').replace(/\D/g, '');

  return {
    databasePath,
    databaseUrl,
    databaseAuthToken,
    isRemoteDatabase,
    storageDir,
    cookieSecure,
    appTimezone: process.env.APP_TIMEZONE || 'Asia/Makassar',
    firebaseProjectId,
    allowedAdminEmails,
    superAdminEmails,
    supportWhatsapp,
  };
}
