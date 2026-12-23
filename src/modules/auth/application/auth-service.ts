import { randomBytes, randomUUID } from 'node:crypto';
import { and, eq, gt, ne } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase } from '@/db';
import { sessions, users, workspaces } from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@/lib/errors';
import { recordAudit } from '@/modules/audit/application/audit-service';
import { hashPassword, verifyPassword } from '../domain/password';
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_DURATION_MS,
} from '../domain/session-token';
import type { ChangePasswordInput, LoginInput, SetupAdminInput } from '../domain/validation';

export interface AuthUser {
  id: string;
  workspaceId: string;
  name: string;
  email: string;
  role: 'ADMIN';
  status: 'ACTIVE' | 'INACTIVE';
}

export interface AuthSessionResult {
  user: AuthUser;
  rawToken: string;
  expiresAt: string;
}

export async function hasAnyUsers(db: AppDatabase): Promise<boolean> {
  const existing = await db.select({ id: users.id }).from(users).limit(1).get();
  return Boolean(existing);
}

export async function setupFirstAdmin(
  db: AppDatabase,
  input: SetupAdminInput
): Promise<AuthSessionResult> {
  const now = nowUtcIso();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const userId = randomUUID();
  const workspaceId = randomUUID();
  const passwordHash = hashPassword(input.password);

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx.select({ id: users.id }).from(users).limit(1).get();
    if (existing) {
      throw new ConflictError('Akun admin awal sudah dibuat. Silakan masuk melalui halaman login.');
    }

    await tx
      .insert(workspaces)
      .values({
        id: workspaceId,
        name: input.name,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await tx
      .insert(users)
      .values({
        id: userId,
        workspaceId,
        name: input.name,
        email: input.email,
        passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await tx
      .insert(sessions)
      .values({
        id: randomUUID(),
        userId,
        tokenHash,
        expiresAt,
        createdAt: now,
      })
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'ADMIN_SETUP',
      entityType: 'users',
      entityId: userId,
      afterData: { name: input.name, email: input.email, role: 'ADMIN' },
    });
  });

  return {
    user: {
      id: userId,
      workspaceId,
      name: input.name,
      email: input.email,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    rawToken,
    expiresAt,
  };
}

/**
 * Public self-registration creating an isolated UMKM workspace for the new account.
 */
export async function registerUser(
  db: AppDatabase,
  input: SetupAdminInput
): Promise<AuthSessionResult> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const now = nowUtcIso();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const userId = randomUUID();
  const workspaceId = randomUUID();
  const passwordHash = hashPassword(input.password);

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .get();
    if (existing) {
      throw new ConflictError('Email ini sudah terdaftar. Silakan masuk melalui halaman login.');
    }

    await tx
      .insert(workspaces)
      .values({
        id: workspaceId,
        name,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await tx
      .insert(users)
      .values({
        id: userId,
        workspaceId,
        name,
        email,
        passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await tx
      .insert(sessions)
      .values({
        id: randomUUID(),
        userId,
        tokenHash,
        expiresAt,
        createdAt: now,
      })
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'ADMIN_REGISTERED',
      entityType: 'users',
      entityId: userId,
      afterData: { name, email, role: 'ADMIN' },
    });
  });

  return {
    user: {
      id: userId,
      workspaceId,
      name,
      email,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    rawToken,
    expiresAt,
  };
}

export async function loginAdmin(db: AppDatabase, input: LoginInput): Promise<AuthSessionResult> {
  const email = input.email.trim().toLowerCase();
  const user = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .get();

  if (!user || user.status !== 'ACTIVE' || !verifyPassword(input.password, user.passwordHash)) {
    throw new UnauthorizedError('Email atau kata sandi salah.');
  }

  const now = nowUtcIso();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);

  await runWriteTransaction(db, async (tx) => {
    await tx
      .insert(sessions)
      .values({
        id: randomUUID(),
        userId: user.id,
        tokenHash,
        expiresAt,
        createdAt: now,
      })
      .run();

    await recordAudit(tx, {
      workspaceId: user.workspaceId,
      userId: user.id,
      action: 'ADMIN_LOGIN',
      entityType: 'sessions',
      entityId: user.id,
    });
  });

  return {
    user: {
      id: user.id,
      workspaceId: user.workspaceId,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
    },
    rawToken,
    expiresAt,
  };
}

export async function getSessionUser(db: AppDatabase, rawToken: string): Promise<AuthUser | null> {
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const now = nowUtcIso();

  const row = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expiresAt,
      id: users.id,
      workspaceId: users.workspaceId,
      name: users.name,
      email: users.email,
      role: users.role,
      status: users.status,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
    .get();

  if (!row || row.status !== 'ACTIVE') {
    return null;
  }

  return {
    id: row.id,
    workspaceId: row.workspaceId,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
  };
}

export async function logoutSession(db: AppDatabase, rawToken: string): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);

  const existing = await db
    .select({ id: sessions.id, userId: sessions.userId, workspaceId: users.workspaceId })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .get();

  if (!existing) return;

  await runWriteTransaction(db, async (tx) => {
    await tx.delete(sessions).where(eq(sessions.id, existing.id)).run();
    await recordAudit(tx, {
      workspaceId: existing.workspaceId,
      userId: existing.userId,
      action: 'ADMIN_LOGOUT',
      entityType: 'sessions',
      entityId: existing.id,
    });
  });
}

export async function changeAdminPassword(
  db: AppDatabase,
  userId: string,
  currentRawToken: string,
  input: ChangePasswordInput
): Promise<void> {
  const now = nowUtcIso();
  const currentTokenHash = hashSessionToken(currentRawToken);

  await runWriteTransaction(db, async (tx) => {
    const user = await tx.select().from(users).where(eq(users.id, userId)).get();
    if (!user) {
      throw new NotFoundError('Akun admin tidak ditemukan.');
    }

    if (!verifyPassword(input.currentPassword, user.passwordHash)) {
      throw new ValidationError('Kata sandi saat ini tidak sesuai.', {
        currentPassword: ['Kata sandi saat ini tidak sesuai.'],
      });
    }

    const newHash = hashPassword(input.newPassword);
    await tx
      .update(users)
      .set({ passwordHash: newHash, updatedAt: now })
      .where(eq(users.id, userId))
      .run();

    // Revoke other active sessions for this user while keeping the current session signed in
    await tx
      .delete(sessions)
      .where(and(eq(sessions.userId, userId), ne(sessions.tokenHash, currentTokenHash)))
      .run();

    await recordAudit(tx, {
      workspaceId: user.workspaceId,
      userId,
      action: 'ADMIN_PASSWORD_CHANGED',
      entityType: 'users',
      entityId: userId,
    });
  });
}

export interface GoogleLoginInput {
  email: string;
  name: string;
  allowedAdminEmails: string[];
}

/**
 * Signs in an existing active user matching the verified Google email, or
 * auto-provisions a new isolated workspace + user. When `allowedAdminEmails` is
 * non-empty, access is restricted strictly to those listed emails; when empty,
 * public registration is open for any verified Google account.
 */
export async function loginOrProvisionGoogleAdmin(
  db: AppDatabase,
  input: GoogleLoginInput
): Promise<AuthSessionResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const whitelist = new Set(input.allowedAdminEmails.map((e) => e.trim().toLowerCase()));
  if (whitelist.size > 0 && !whitelist.has(normalizedEmail)) {
    throw new ForbiddenError(
      'Email Google ini tidak diizinkan masuk. Hubungi pengelola aplikasi.'
    );
  }

  const now = nowUtcIso();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);

  const existing = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .get();

  if (existing) {
    if (existing.status !== 'ACTIVE') {
      throw new UnauthorizedError('Akun ini sedang dinonaktifkan.');
    }

    await runWriteTransaction(db, async (tx) => {
      await tx
        .insert(sessions)
        .values({
          id: randomUUID(),
          userId: existing.id,
          tokenHash,
          expiresAt,
          createdAt: now,
        })
        .run();

      await recordAudit(tx, {
        workspaceId: existing.workspaceId,
        userId: existing.id,
        action: 'ADMIN_GOOGLE_LOGIN',
        entityType: 'sessions',
        entityId: existing.id,
      });
    });

    return {
      user: {
        id: existing.id,
        workspaceId: existing.workspaceId,
        name: existing.name,
        email: existing.email,
        role: existing.role,
        status: existing.status,
      },
      rawToken,
      expiresAt,
    };
  }

  const userId = randomUUID();
  const workspaceId = randomUUID();
  const randomPasswordHash = hashPassword(randomBytes(32).toString('hex'));
  const safeName = input.name.trim().slice(0, 100) || 'Admin';

  await runWriteTransaction(db, async (tx) => {
    await tx
      .insert(workspaces)
      .values({
        id: workspaceId,
        name: safeName,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await tx
      .insert(users)
      .values({
        id: userId,
        workspaceId,
        name: safeName,
        email: normalizedEmail,
        passwordHash: randomPasswordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await tx
      .insert(sessions)
      .values({
        id: randomUUID(),
        userId,
        tokenHash,
        expiresAt,
        createdAt: now,
      })
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'ADMIN_GOOGLE_PROVISIONED',
      entityType: 'users',
      entityId: userId,
      afterData: { name: safeName, email: normalizedEmail, role: 'ADMIN' },
    });
  });

  return {
    user: {
      id: userId,
      workspaceId,
      name: safeName,
      email: normalizedEmail,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    rawToken,
    expiresAt,
  };
}
