import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { AppDatabase } from '@/db';
import { getAppEnv } from '@/lib/env';
import { hashPassword, verifyPassword } from '@/modules/auth/domain/password';
import {
  assertLoginAllowed,
  clearLoginRateLimit,
  recordFailedLoginAttempt,
  resetAllLoginRateLimits,
} from '@/modules/auth/infrastructure/login-rate-limit';
import { validateBackupBundle } from '@/modules/backup/application/backup-service';
import { saveBusinessLogo } from '@/modules/business-profile/application/business-profile-service';

function makeEmptyTables() {
  return {
    businessProfiles: [] as Record<string, unknown>[],
    products: [] as Record<string, unknown>[],
    partners: [] as Record<string, unknown>[],
    partnerAgreements: [] as Record<string, unknown>[],
    partnerProducts: [] as Record<string, unknown>[],
    consignments: [] as Record<string, unknown>[],
    consignmentItems: [] as Record<string, unknown>[],
    stockLedger: [] as Record<string, unknown>[],
    reconciliations: [] as Record<string, unknown>[],
    reconciliationItems: [] as Record<string, unknown>[],
    returnRecords: [] as Record<string, unknown>[],
    invoices: [] as Record<string, unknown>[],
    invoiceReconciliations: [] as Record<string, unknown>[],
    invoiceItems: [] as Record<string, unknown>[],
    payments: [] as Record<string, unknown>[],
    paymentAllocations: [] as Record<string, unknown>[],
    documents: [] as Record<string, unknown>[],
    documentSequences: [] as Record<string, unknown>[],
    auditLogs: [] as Record<string, unknown>[],
  };
}

function makeSignedBundle(tables: ReturnType<typeof makeEmptyTables>) {
  return {
    format: 'titiptrack-backup' as const,
    schemaVersion: 1 as const,
    exportedAt: '2026-12-21T00:00:00.000Z',
    checksum: createHash('sha256').update(JSON.stringify(tables)).digest('hex'),
    tables,
  };
}

describe('security hardening: password verification', () => {
  it('accepts a valid scrypt hash and rejects wrong passwords', () => {
    const hash = hashPassword('super-secret-123');
    expect(verifyPassword('super-secret-123', hash)).toBe(true);
    expect(verifyPassword('wrong-password', hash)).toBe(false);
  });

  it('rejects malformed, non-hex, and truncated hashes instead of passing empty comparison', () => {
    expect(verifyPassword('anything', 'scrypt:salt:zzzz')).toBe(false);
    expect(verifyPassword('anything', 'scrypt:salt:deadbeef')).toBe(false);
    expect(verifyPassword('anything', 'scrypt:salt:')).toBe(false);
    expect(verifyPassword('anything', 'scrypt::')).toBe(false);
    expect(verifyPassword('anything', 'invalid')).toBe(false);
    expect(verifyPassword('anything', '')).toBe(false);
  });
});

describe('security hardening: backup bundle storage paths', () => {
  it('rejects path traversal or absolute paths in documents.filePath', () => {
    for (const badPath of ['../secret.pdf', 'documents/../../secret.pdf', '/etc/passwd', 'C:\\secret.pdf', '']) {
      const tables = makeEmptyTables();
      tables.documents.push({ id: 'doc-1', filePath: badPath });
      expect(() => validateBackupBundle(makeSignedBundle(tables))).toThrow(/path berkas dokumen/i);
    }
  });

  it('rejects path traversal or absolute paths in businessProfiles.logoPath', () => {
    for (const badPath of ['../secret.png', 'uploads/../../secret.png', '/etc/passwd', 'C:\\logo.png', '']) {
      const tables = makeEmptyTables();
      tables.businessProfiles.push({ id: 'bp-1', logoPath: badPath });
      expect(() => validateBackupBundle(makeSignedBundle(tables))).toThrow(/path logo usaha/i);
    }
  });

  it('accepts valid relative storage paths and null logoPath', () => {
    const tables = makeEmptyTables();
    tables.documents.push({ id: 'doc-1', filePath: 'documents/invoices/inv-1-v1.pdf' });
    tables.businessProfiles.push({ id: 'bp-1', logoPath: 'uploads/business-logo.png' });
    expect(() => validateBackupBundle(makeSignedBundle(tables))).not.toThrow();

    tables.businessProfiles[0] = { id: 'bp-1', logoPath: null };
    expect(() => validateBackupBundle(makeSignedBundle(tables))).not.toThrow();
  });
});

describe('security hardening: business logo magic bytes', () => {
  it('rejects files with only a partial 4-byte PNG signature', async () => {
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x00, 0x00, 0x00]);
    await expect(
      saveBusinessLogo(null as unknown as AppDatabase, 'default-workspace', 'user-1', fakePng, 'image/png')
    ).rejects.toThrow(/Format logo harus PNG, JPEG, atau WebP yang valid/i);
  });
});

describe('security hardening: login rate limiter & COOKIE_SECURE auto-HTTPS', () => {
  it('blocks login after 5 failed attempts within 15 minutes and resets after clear or window expiry', () => {
    resetAllLoginRateLimits();
    const key = '127.0.0.1:admin@usaha.id';
    const t0 = 1_000_000;

    for (let i = 0; i < 5; i += 1) {
      expect(() => assertLoginAllowed(key, t0 + i * 1000)).not.toThrow();
      recordFailedLoginAttempt(key, t0 + i * 1000);
    }

    expect(() => assertLoginAllowed(key, t0 + 10_000)).toThrow(/Terlalu banyak percobaan/i);
    // Different email/IP is unaffected
    expect(() => assertLoginAllowed('127.0.0.1:other@usaha.id', t0 + 10_000)).not.toThrow();
    // Expires after 15 minutes
    expect(() => assertLoginAllowed(key, t0 + 16 * 60 * 1000)).not.toThrow();

    recordFailedLoginAttempt(key, t0 + 20 * 60 * 1000);
    clearLoginRateLimit(key);
    expect(() => assertLoginAllowed(key, t0 + 20 * 60 * 1000)).not.toThrow();
  });

  it('auto-enables cookieSecure when APP_BASE_URL uses https:// and COOKIE_SECURE is unset', () => {
    const prevCookie = process.env.COOKIE_SECURE;
    const prevBase = process.env.APP_BASE_URL;
    try {
      delete process.env.COOKIE_SECURE;
      process.env.APP_BASE_URL = 'https://titiptrack.usaha.id';
      expect(getAppEnv().cookieSecure).toBe(true);

      process.env.APP_BASE_URL = 'http://localhost:3000';
      expect(getAppEnv().cookieSecure).toBe(false);

      process.env.COOKIE_SECURE = 'false';
      process.env.APP_BASE_URL = 'https://titiptrack.usaha.id';
      expect(getAppEnv().cookieSecure).toBe(false);
    } finally {
      if (prevCookie === undefined) delete process.env.COOKIE_SECURE;
      else process.env.COOKIE_SECURE = prevCookie;
      if (prevBase === undefined) delete process.env.APP_BASE_URL;
      else process.env.APP_BASE_URL = prevBase;
    }
  });
});
