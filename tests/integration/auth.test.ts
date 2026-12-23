import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDatabase, runWriteTransaction, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { auditLogs, sessions, users } from '@/db/schema';
import { ConflictError, UnauthorizedError } from '@/lib/errors';
import { nextDocumentNumber } from '@/lib/sequence';
import {
  getSessionUser,
  hasAnyUsers,
  loginAdmin,
  logoutSession,
  setupFirstAdmin,
} from '@/modules/auth/application/auth-service';

describe('Phase 1 integration: auth, audit logs, and document sequences', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
  });

  afterEach(() => {
    db.$client.close();
  });

  it('handles initial admin setup, duplicate protection, login, session validation, and logout', async () => {
    expect(await hasAnyUsers(db)).toBe(false);

    const setupResult = await setupFirstAdmin(db, {
      name: 'Admin Utama',
      email: 'admin@titiptrack.local',
      password: 'PasswordKuat123!',
    });

    expect(setupResult.user.email).toBe('admin@titiptrack.local');
    expect(setupResult.user.role).toBe('ADMIN');
    expect(await hasAnyUsers(db)).toBe(true);

    // Stored password must be hashed, never plaintext
    const storedUser = await db.select().from(users).where(eq(users.id, setupResult.user.id)).get();
    expect(storedUser?.passwordHash).toMatch(/^scrypt:/);
    expect(storedUser?.passwordHash).not.toContain('PasswordKuat123!');

    // Second setup attempt must be rejected
    await expect(
      setupFirstAdmin(db, {
        name: 'Admin Kedua',
        email: 'other@titiptrack.local',
        password: 'PasswordKuat123!',
      })
    ).rejects.toThrow(ConflictError);

    // Session token resolves active admin
    const activeUser = await getSessionUser(db, setupResult.rawToken);
    expect(activeUser?.id).toBe(setupResult.user.id);
    expect(await getSessionUser(db, 'invalid-token')).toBeNull();

    // Wrong password rejected
    await expect(
      loginAdmin(db, { email: 'admin@titiptrack.local', password: 'SalahPassword' })
    ).rejects.toThrow(UnauthorizedError);

    // Valid login creates a new session
    const loginResult = await loginAdmin(db, {
      email: 'admin@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    expect(loginResult.rawToken).not.toBe(setupResult.rawToken);
    expect((await getSessionUser(db, loginResult.rawToken))?.id).toBe(setupResult.user.id);

    // Logout revokes only that session
    await logoutSession(db, loginResult.rawToken);
    expect(await getSessionUser(db, loginResult.rawToken)).toBeNull();
    expect(await getSessionUser(db, setupResult.rawToken)).not.toBeNull();

    // Expired sessions are rejected
    await db
      .update(sessions)
      .set({ expiresAt: '2020-01-01T00:00:00.000Z' })
      .run();
    expect(await getSessionUser(db, setupResult.rawToken)).toBeNull();

    // Audit logs recorded setup, login, and logout
    const logs = await db.select().from(auditLogs).all();
    expect(logs.map((l) => l.action)).toEqual(['ADMIN_SETUP', 'ADMIN_LOGIN', 'ADMIN_LOGOUT']);
  });

  it('generates sequential monthly document numbers and rolls back on failure', async () => {
    const fixedDate = new Date('2026-12-16T07:00:00.000Z');
    const wsId = 'default-workspace';

    const num1 = await runWriteTransaction(db, (tx) => nextDocumentNumber(tx, wsId, 'TTP', fixedDate));
    const num2 = await runWriteTransaction(db, (tx) => nextDocumentNumber(tx, wsId, 'TTP', fixedDate));
    expect(num1).toBe('TTP-202612-0001');
    expect(num2).toBe('TTP-202612-0002');

    // Aborted transaction must not advance the sequence
    await expect(
      runWriteTransaction(db, async (tx) => {
        await nextDocumentNumber(tx, wsId, 'TTP', fixedDate);
        throw new Error('simulated failure');
      })
    ).rejects.toThrow('simulated failure');

    const num3 = await runWriteTransaction(db, (tx) => nextDocumentNumber(tx, wsId, 'TTP', fixedDate));
    expect(num3).toBe('TTP-202612-0003');
  });
});
