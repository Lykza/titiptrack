import { randomBytes, randomUUID } from 'node:crypto';
import { and, desc, eq, gt } from 'drizzle-orm';
import { z } from 'zod';
import { runWriteTransaction, type AppDatabase } from '@/db';
import {
  businessProfiles,
  partnerAccountLinks,
  partnerAccounts,
  partnerAccountSessions,
  partners,
  type PartnerRecord,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
} from '@/lib/errors';
import { hashPassword, verifyPassword } from '@/modules/auth/domain/password';
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_DURATION_MS,
} from '@/modules/auth/domain/session-token';
import {
  findWorkspaceOwnerUserId,
  getPartnerPortalViewByPartner,
  submitPartnerPortalReconciliationByPartner,
  submitPartnerPortalReturnByPartner,
  type PartnerPortalView,
  type PortalReconciliationInput,
  type PortalReturnInput,
} from './portal-service';

export const partnerRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter').max(100),
  email: z.string().trim().email('Format email tidak valid').max(150),
  password: z.string().min(8, 'Kata sandi minimal 8 karakter').max(128),
  whatsappNumber: z.string().trim().max(30).default(''),
});

export const partnerLoginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid').max(150),
  password: z.string().min(1, 'Kata sandi wajib diisi').max(128),
});

export const partnerClaimCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4, 'Kode toko minimal 4 karakter')
    .max(20, 'Kode toko terlalu panjang'),
});

export interface PartnerAccountUser {
  id: string;
  name: string;
  email: string;
  whatsappNumber: string;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface PartnerAccountSessionResult {
  account: PartnerAccountUser;
  rawToken: string;
  expiresAt: string;
}

export interface LinkedPartnerStoreSummary {
  linkId: string;
  partnerId: string;
  partnerName: string;
  businessName: string;
  isActive: boolean;
  hasPortalAccess: boolean;
  linkedAt: string;
}

export async function registerPartnerAccount(
  db: AppDatabase,
  input: z.infer<typeof partnerRegisterSchema>
): Promise<PartnerAccountSessionResult> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const whatsappNumber = input.whatsappNumber.trim();
  const now = nowUtcIso();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const accountId = randomUUID();
  const passwordHash = hashPassword(input.password);

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select({ id: partnerAccounts.id })
      .from(partnerAccounts)
      .where(eq(partnerAccounts.email, email))
      .get();

    if (existing) {
      throw new ConflictError('Email sudah terdaftar sebagai akun Toko Mitra. Silakan masuk.');
    }

    await tx
      .insert(partnerAccounts)
      .values({
        id: accountId,
        name,
        email,
        passwordHash,
        whatsappNumber,
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await tx
      .insert(partnerAccountSessions)
      .values({
        id: randomUUID(),
        partnerAccountId: accountId,
        tokenHash,
        expiresAt,
        createdAt: now,
      })
      .run();
  });

  return {
    account: {
      id: accountId,
      name,
      email,
      whatsappNumber,
      status: 'ACTIVE',
    },
    rawToken,
    expiresAt,
  };
}

export async function loginPartnerAccount(
  db: AppDatabase,
  input: z.infer<typeof partnerLoginSchema>
): Promise<PartnerAccountSessionResult> {
  const email = input.email.trim().toLowerCase();
  const account = await db
    .select()
    .from(partnerAccounts)
    .where(eq(partnerAccounts.email, email))
    .get();

  if (!account || !verifyPassword(input.password, account.passwordHash)) {
    throw new UnauthorizedError('Email atau kata sandi salah.');
  }

  if (account.status !== 'ACTIVE') {
    throw new UnauthorizedError('Akun Toko Mitra ini sedang dinonaktifkan.');
  }

  const now = nowUtcIso();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);

  await db
    .insert(partnerAccountSessions)
    .values({
      id: randomUUID(),
      partnerAccountId: account.id,
      tokenHash,
      expiresAt,
      createdAt: now,
    })
    .run();

  return {
    account: {
      id: account.id,
      name: account.name,
      email: account.email,
      whatsappNumber: account.whatsappNumber,
      status: account.status,
    },
    rawToken,
    expiresAt,
  };
}

export async function loginOrProvisionGooglePartnerAccount(
  db: AppDatabase,
  input: { email: string; name: string }
): Promise<PartnerAccountSessionResult> {
  const email = input.email.trim().toLowerCase();
  const now = nowUtcIso();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS).toISOString();
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);

  const existing = await db
    .select()
    .from(partnerAccounts)
    .where(eq(partnerAccounts.email, email))
    .get();

  if (existing) {
    if (existing.status !== 'ACTIVE') {
      throw new UnauthorizedError('Akun Toko Mitra ini sedang dinonaktifkan.');
    }

    await db
      .insert(partnerAccountSessions)
      .values({
        id: randomUUID(),
        partnerAccountId: existing.id,
        tokenHash,
        expiresAt,
        createdAt: now,
      })
      .run();

    return {
      account: {
        id: existing.id,
        name: existing.name,
        email: existing.email,
        whatsappNumber: existing.whatsappNumber,
        status: existing.status,
      },
      rawToken,
      expiresAt,
    };
  }

  const accountId = randomUUID();
  const safeName = input.name.trim().slice(0, 100) || 'Toko Mitra';
  const randomPasswordHash = hashPassword(randomBytes(32).toString('hex'));

  await runWriteTransaction(db, async (tx) => {
    await tx
      .insert(partnerAccounts)
      .values({
        id: accountId,
        name: safeName,
        email,
        passwordHash: randomPasswordHash,
        whatsappNumber: '',
        status: 'ACTIVE',
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await tx
      .insert(partnerAccountSessions)
      .values({
        id: randomUUID(),
        partnerAccountId: accountId,
        tokenHash,
        expiresAt,
        createdAt: now,
      })
      .run();
  });

  return {
    account: {
      id: accountId,
      name: safeName,
      email,
      whatsappNumber: '',
      status: 'ACTIVE',
    },
    rawToken,
    expiresAt,
  };
}

export async function getPartnerAccountSessionUser(
  db: AppDatabase,
  rawToken: string | null
): Promise<PartnerAccountUser | null> {
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken);
  const now = nowUtcIso();

  const row = await db
    .select({
      id: partnerAccounts.id,
      name: partnerAccounts.name,
      email: partnerAccounts.email,
      whatsappNumber: partnerAccounts.whatsappNumber,
      status: partnerAccounts.status,
    })
    .from(partnerAccountSessions)
    .innerJoin(partnerAccounts, eq(partnerAccountSessions.partnerAccountId, partnerAccounts.id))
    .where(
      and(
        eq(partnerAccountSessions.tokenHash, tokenHash),
        gt(partnerAccountSessions.expiresAt, now),
        eq(partnerAccounts.status, 'ACTIVE')
      )
    )
    .get();

  return row ?? null;
}

export async function logoutPartnerAccount(
  db: AppDatabase,
  rawToken: string | null
): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashSessionToken(rawToken);
  await db
    .delete(partnerAccountSessions)
    .where(eq(partnerAccountSessions.tokenHash, tokenHash))
    .run();
}

export async function claimPartnerStoreByCode(
  db: AppDatabase,
  partnerAccountId: string,
  rawCode: string
): Promise<LinkedPartnerStoreSummary> {
  const normalizedCode = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!normalizedCode) {
    throw new NotFoundError('Kode toko tidak valid.');
  }

  const partner = await db
    .select()
    .from(partners)
    .where(eq(partners.portalCode, normalizedCode))
    .get();

  if (!partner || !partner.isActive || !partner.portalToken) {
    throw new NotFoundError(
      'Kode toko tidak ditemukan, belum diaktifkan oleh produsen, atau toko sedang nonaktif.'
    );
  }

  const profile = await db
    .select({ businessName: businessProfiles.businessName })
    .from(businessProfiles)
    .where(eq(businessProfiles.workspaceId, partner.workspaceId))
    .get();

  const existingLink = await db
    .select()
    .from(partnerAccountLinks)
    .where(
      and(
        eq(partnerAccountLinks.partnerAccountId, partnerAccountId),
        eq(partnerAccountLinks.partnerId, partner.id)
      )
    )
    .get();

  const now = nowUtcIso();
  const linkId = existingLink?.id ?? randomUUID();

  if (!existingLink) {
    await db
      .insert(partnerAccountLinks)
      .values({
        id: linkId,
        partnerAccountId,
        partnerId: partner.id,
        createdAt: now,
      })
      .run();
  }

  return {
    linkId,
    partnerId: partner.id,
    partnerName: partner.name,
    businessName: profile?.businessName || 'Produsen TitipTrack',
    isActive: partner.isActive,
    hasPortalAccess: Boolean(partner.portalToken && partner.isActive),
    linkedAt: existingLink?.createdAt ?? now,
  };
}

export async function unlinkPartnerStore(
  db: AppDatabase,
  partnerAccountId: string,
  partnerId: string
): Promise<void> {
  const existing = await db
    .select({ id: partnerAccountLinks.id })
    .from(partnerAccountLinks)
    .where(
      and(
        eq(partnerAccountLinks.partnerAccountId, partnerAccountId),
        eq(partnerAccountLinks.partnerId, partnerId)
      )
    )
    .get();

  if (!existing) {
    throw new NotFoundError('Koneksi toko tidak ditemukan.');
  }

  await db
    .delete(partnerAccountLinks)
    .where(eq(partnerAccountLinks.id, existing.id))
    .run();
}

export async function listLinkedPartnerStores(
  db: AppDatabase,
  partnerAccountId: string
): Promise<LinkedPartnerStoreSummary[]> {
  const rows = await db
    .select({
      linkId: partnerAccountLinks.id,
      linkedAt: partnerAccountLinks.createdAt,
      partnerId: partners.id,
      partnerName: partners.name,
      isActive: partners.isActive,
      portalToken: partners.portalToken,
      workspaceId: partners.workspaceId,
    })
    .from(partnerAccountLinks)
    .innerJoin(partners, eq(partnerAccountLinks.partnerId, partners.id))
    .where(eq(partnerAccountLinks.partnerAccountId, partnerAccountId))
    .orderBy(desc(partnerAccountLinks.createdAt))
    .all();

  const results: LinkedPartnerStoreSummary[] = [];
  for (const row of rows) {
    if (!row.isActive || !row.portalToken) {
      continue;
    }
    const profile = await db
      .select({ businessName: businessProfiles.businessName })
      .from(businessProfiles)
      .where(eq(businessProfiles.workspaceId, row.workspaceId))
      .get();

    results.push({
      linkId: row.linkId,
      partnerId: row.partnerId,
      partnerName: row.partnerName,
      businessName: profile?.businessName || 'Produsen TitipTrack',
      isActive: row.isActive,
      hasPortalAccess: true,
      linkedAt: row.linkedAt,
    });
  }

  return results;
}

async function resolveLinkedPartner(
  db: AppDatabase,
  partnerAccountId: string,
  partnerId: string
): Promise<{ partner: PartnerRecord; ownerUserId: string }> {
  const row = await db
    .select({ partner: partners })
    .from(partnerAccountLinks)
    .innerJoin(partners, eq(partnerAccountLinks.partnerId, partners.id))
    .where(
      and(
        eq(partnerAccountLinks.partnerAccountId, partnerAccountId),
        eq(partnerAccountLinks.partnerId, partnerId)
      )
    )
    .get();

  if (!row || !row.partner.isActive || !row.partner.portalToken) {
    throw new NotFoundError(
      'Toko mitra tidak ditemukan atau akses portal telah dinonaktifkan oleh produsen.'
    );
  }

  const ownerUserId = await findWorkspaceOwnerUserId(db, row.partner.workspaceId);
  return { partner: row.partner, ownerUserId };
}

export async function getLinkedPartnerPortalView(
  db: AppDatabase,
  partnerAccountId: string,
  partnerId: string
): Promise<PartnerPortalView> {
  const { partner } = await resolveLinkedPartner(db, partnerAccountId, partnerId);
  return getPartnerPortalViewByPartner(db, partner);
}

export async function submitLinkedPartnerReturn(
  db: AppDatabase,
  partnerAccountId: string,
  partnerId: string,
  input: PortalReturnInput
) {
  const { partner, ownerUserId } = await resolveLinkedPartner(db, partnerAccountId, partnerId);
  return submitPartnerPortalReturnByPartner(db, partner, ownerUserId, input);
}

export async function submitLinkedPartnerReconciliation(
  db: AppDatabase,
  partnerAccountId: string,
  partnerId: string,
  input: PortalReconciliationInput
) {
  const { partner, ownerUserId } = await resolveLinkedPartner(db, partnerAccountId, partnerId);
  return submitPartnerPortalReconciliationByPartner(db, partner, ownerUserId, input);
}
