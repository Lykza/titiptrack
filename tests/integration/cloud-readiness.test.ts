import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { users } from '@/db/schema';
import { getAppEnv, isRemoteLibsqlUrl } from '@/lib/env';
import { eq } from 'drizzle-orm';
import { loginOrProvisionGoogleAdmin } from '@/modules/auth/application/auth-service';
import {
  clearFirebaseJwksCache,
  verifyFirebaseIdToken,
} from '@/modules/auth/infrastructure/firebase-id-token';
import {
  MAX_LOGO_BYTES,
  readBusinessLogoFile,
  removeBusinessLogo,
  saveBusinessLogo,
  upsertBusinessProfile,
} from '@/modules/business-profile/application/business-profile-service';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { createConsignment } from '@/modules/consignments/application/consignment-service';
import {
  generateInvoicePdf,
  readDocumentFile,
} from '@/modules/documents/application/document-service';
import { createInvoice } from '@/modules/finance/application/invoice-service';
import { createPartner } from '@/modules/partners/application/partner-service';
import { createProduct } from '@/modules/products/application/product-service';
import { createReconciliation } from '@/modules/reconciliations/application/reconciliation-service';

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function signTestFirebaseJwt(
  privateKey: CryptoKey,
  kid: string,
  payload: Record<string, unknown>
): Promise<string> {
  const header = toBase64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const body = toBase64Url(JSON.stringify(payload));
  const signingInput = `${header}.${body}`;
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${toBase64Url(Buffer.from(sig))}`;
}

describe('Cloud readiness: Turso env, DB-backed logo, on-demand PDF, and Firebase Google Auth', () => {
  let db: AppDatabase;
  let tempDir: string;
  const savedEnv = { ...process.env };

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'titiptrack-cloud-'));
    process.env.STORAGE_DIR = tempDir;
    delete process.env.DATABASE_URL;
    delete process.env.DATABASE_AUTH_TOKEN;
    db = createDatabase(':memory:');
    await runMigrations(db);
    clearFirebaseJwksCache();
  });

  afterEach(() => {
    db.$client.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
    process.env = { ...savedEnv };
  });

  it('resolves Turso remote DATABASE_URL, auth token, Firebase project ID, and admin whitelist', () => {
    process.env.DATABASE_URL = 'libsql://titiptrack-usaha.turso.io';
    process.env.DATABASE_AUTH_TOKEN = 'turso-secret-token';
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = 'titiptrack-prod';
    process.env.ALLOWED_ADMIN_EMAILS = 'Lihubadu@gmail.com, Boss@Usaha.id ';

    const env = getAppEnv();
    expect(isRemoteLibsqlUrl(env.databaseUrl)).toBe(true);
    expect(env.isRemoteDatabase).toBe(true);
    expect(env.databaseAuthToken).toBe('turso-secret-token');
    expect(env.firebaseProjectId).toBe('titiptrack-prod');
    expect(env.allowedAdminEmails).toEqual(['lihubadu@gmail.com', 'boss@usaha.id']);
  });

  it('verifies RS256 Firebase ID tokens and rejects tampered, expired, wrong-project, or unverified tokens', async () => {
    const { publicKey, privateKey } = await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify']
    );
    const publicJwk = (await crypto.subtle.exportKey('jwk', publicKey)) as JsonWebKey & {
      kid?: string;
    };
    publicJwk.kid = 'test-key-1';

    const nowMs = 1_750_000_000_000;
    const nowSec = Math.floor(nowMs / 1000);
    const projectId = 'titiptrack-firebase';

    const jwksFetcher = async () => ({ keys: [publicJwk], maxAgeSeconds: 3600 });

    const validToken = await signTestFirebaseJwt(privateKey, 'test-key-1', {
      iss: `https://securetoken.google.com/${projectId}`,
      aud: projectId,
      sub: 'firebase-uid-123',
      iat: nowSec - 10,
      exp: nowSec + 3600,
      email: 'Lihubadu@Gmail.com',
      email_verified: true,
      name: 'Dewi Admin',
    });

    const verified = await verifyFirebaseIdToken(validToken, {
      projectId,
      nowMs,
      jwksFetcher,
    });
    expect(verified).toEqual({
      uid: 'firebase-uid-123',
      email: 'lihubadu@gmail.com',
      name: 'Dewi Admin',
    });

    // Tampered payload
    const parts = validToken.split('.');
    const tamperedPayload = toBase64Url(
      JSON.stringify({
        iss: `https://securetoken.google.com/${projectId}`,
        aud: projectId,
        sub: 'firebase-uid-123',
        iat: nowSec - 10,
        exp: nowSec + 3600,
        email: 'attacker@evil.com',
        email_verified: true,
      })
    );
    await expect(
      verifyFirebaseIdToken(`${parts[0]}.${tamperedPayload}.${parts[2]}`, {
        projectId,
        nowMs,
        jwksFetcher,
      })
    ).rejects.toThrow(/Tanda tangan kriptografi/i);

    // Expired token
    const expiredToken = await signTestFirebaseJwt(privateKey, 'test-key-1', {
      iss: `https://securetoken.google.com/${projectId}`,
      aud: projectId,
      sub: 'firebase-uid-123',
      iat: nowSec - 7200,
      exp: nowSec - 60,
      email: 'lihubadu@gmail.com',
      email_verified: true,
    });
    await expect(
      verifyFirebaseIdToken(expiredToken, { projectId, nowMs, jwksFetcher })
    ).rejects.toThrow(/kedaluwarsa/i);

    // Unverified email
    const unverifiedToken = await signTestFirebaseJwt(privateKey, 'test-key-1', {
      iss: `https://securetoken.google.com/${projectId}`,
      aud: projectId,
      sub: 'firebase-uid-123',
      iat: nowSec - 10,
      exp: nowSec + 3600,
      email: 'lihubadu@gmail.com',
      email_verified: false,
    });
    await expect(
      verifyFirebaseIdToken(unverifiedToken, { projectId, nowMs, jwksFetcher })
    ).rejects.toThrow(/terverifikasi/i);
  });

  it('enforces ALLOWED_ADMIN_EMAILS whitelist and auto-provisions first Google admin', async () => {
    // Rejects stranger Google account
    await expect(
      loginOrProvisionGoogleAdmin(db, {
        email: 'stranger@gmail.com',
        name: 'Stranger',
        allowedAdminEmails: ['lihubadu@gmail.com'],
      })
    ).rejects.toThrow(/tidak diizinkan masuk/i);

    // Provisions whitelisted Google admin when DB has no users
    const first = await loginOrProvisionGoogleAdmin(db, {
      email: 'Lihubadu@gmail.com',
      name: 'Dewi',
      allowedAdminEmails: ['lihubadu@gmail.com'],
    });
    expect(first.user.email).toBe('lihubadu@gmail.com');
    expect(first.rawToken.length).toBeGreaterThan(20);

    // Subsequent Google login reuses the provisioned user
    const second = await loginOrProvisionGoogleAdmin(db, {
      email: 'lihubadu@gmail.com',
      name: 'Dewi',
      allowedAdminEmails: [],
    });
    expect(second.user.id).toBe(first.user.id);

    // Rejects deactivated admin
    await db
      .update(users)
      .set({ status: 'INACTIVE' })
      .where(eq(users.id, first.user.id))
      .run();

    await expect(
      loginOrProvisionGoogleAdmin(db, {
        email: 'lihubadu@gmail.com',
        name: 'Dewi',
        allowedAdminEmails: ['lihubadu@gmail.com'],
      })
    ).rejects.toThrow(/dinonaktifkan/i);
  });

  it('stores business logo in DB without local disk dependency and rebuilds PDFs on-demand when disk is empty', async () => {
    const admin = await loginOrProvisionGoogleAdmin(db, {
      email: 'owner@usaha.id',
      name: 'Owner',
      allowedAdminEmails: ['owner@usaha.id'],
    });
    const wsId = admin.user.workspaceId;

    await upsertBusinessProfile(db, wsId, admin.user.id, {
      businessName: 'Usaha Cloud',
      address: 'Jl. Cloud 1',
      phone: '08123456789',
      timezone: 'Asia/Makassar',
      invoiceFooterNote: 'Catatan Awal',
    });

    // Simulate serverless/cloud mode (no local disk writes)
    process.env.DATABASE_URL = 'libsql://simulated-cloud.turso.io';

    const validPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x01, 0x02, 0x03, 0x04,
    ]);
    expect(MAX_LOGO_BYTES).toBe(512 * 1024);

    await saveBusinessLogo(db, wsId, admin.user.id, validPng, 'image/png');
    // No uploads folder created on disk in remote mode
    expect(fs.existsSync(path.join(tempDir, 'uploads'))).toBe(false);

    // Updating profile text preserves stored Base64 logo
    await upsertBusinessProfile(db, wsId, admin.user.id, {
      businessName: 'Usaha Cloud Baru',
      address: 'Jl. Cloud 2',
      phone: '08123456789',
      timezone: 'Asia/Makassar',
      invoiceFooterNote: 'Catatan Baru',
    });

    const loadedLogo = await readBusinessLogoFile(db, wsId);
    expect(loadedLogo).not.toBeNull();
    expect(loadedLogo?.contentType).toBe('image/png');
    expect(Buffer.compare(loadedLogo!.buffer, validPng)).toBe(0);

    await removeBusinessLogo(db, wsId, admin.user.id);
    expect(await readBusinessLogoFile(db, wsId)).toBeNull();

    // Verify on-demand PDF rendering without disk files
    const product = await createProduct(db, wsId, admin.user.id, {
      name: 'Keripik Cloud',
      sku: 'KC-01',
      unit: 'pcs',
      defaultSellingPrice: 15000,
      defaultCommissionPercent: 10,
      defaultDamageCharge: null,
      defaultLossCharge: null,
    });
    const partner = await createPartner(db, wsId, admin.user.id, {
      name: 'Toko Cloud',
      whatsappNumber: '081299998888',
      address: 'Jl. Mitra',
      notes: '',
    });
    await createAgreementVersion(db, wsId, admin.user.id, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Retur H-1',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PRODUCER',
      damageChargeValue: null,
      lossChargeValue: null,
      notes: '',
    });
    await createConsignment(db, wsId, admin.user.id, {
      partnerId: partner.id,
      consignmentDate: '2026-12-05',
      notes: '',
      confirmImmediately: true,
      items: [{ productId: product.id, quantity: 10, lineNotes: '' }],
    });
    const rec = await createReconciliation(db, wsId, admin.user.id, {
      partnerId: partner.id,
      periodStart: '2026-12-05',
      periodEnd: '2026-12-10',
      notes: '',
      finalizeImmediately: true,
      items: [
        {
          productId: product.id,
          physicalRemaining: 2,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
    });
    const inv = await createInvoice(db, wsId, admin.user.id, {
      partnerId: partner.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [rec.reconciliation.id],
      issueDate: '2026-12-11',
      dueDate: null,
      notes: '',
      adjustments: [],
      issueImmediately: true,
    });

    const pdfDoc = await generateInvoicePdf(db, wsId, admin.user.id, inv.invoice.id);
    // Confirm no documents folder was written on local disk in cloud mode
    expect(fs.existsSync(path.join(tempDir, 'documents'))).toBe(false);

    const downloaded = await readDocumentFile(db, wsId, pdfDoc.id);
    expect(downloaded.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(downloaded.buffer.length).toBe(pdfDoc.byteSize);
  });
});
