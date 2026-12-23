import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { isRemoteDatabaseInstance, runWriteTransaction, type AppDatabase } from '@/db';
import { businessProfiles } from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { getAppEnv } from '@/lib/env';
import { ValidationError } from '@/lib/errors';
import { recordAudit } from '@/modules/audit/application/audit-service';
import type { UpsertBusinessProfileInput } from '../domain/validation';

export interface BusinessProfileView {
  id: string | null;
  businessName: string;
  address: string;
  phone: string;
  logoPath: string | null;
  timezone: string;
  invoiceFooterNote: string;
  updatedAt: string | null;
}

interface ParsedDocumentSettings {
  invoiceFooterNote: string;
  logoDataBase64?: string;
  logoMimeType?: string;
}

const ALLOWED_LOGO_TYPES: Record<string, { ext: string; checkMagic: (buf: Buffer) => boolean }> = {
  'image/png': {
    ext: 'png',
    checkMagic: (buf) =>
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a,
  },
  'image/jpeg': {
    ext: 'jpg',
    checkMagic: (buf) => buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  'image/webp': {
    ext: 'webp',
    checkMagic: (buf) =>
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP',
  },
};

export const MAX_LOGO_BYTES = 512 * 1024;

function isPathInsideRoot(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

function parseDocumentSettings(raw: string): ParsedDocumentSettings {
  try {
    const parsed = JSON.parse(raw) as {
      invoiceFooterNote?: unknown;
      logoDataBase64?: unknown;
      logoMimeType?: unknown;
    };
    return {
      invoiceFooterNote:
        typeof parsed.invoiceFooterNote === 'string' ? parsed.invoiceFooterNote : '',
      logoDataBase64:
        typeof parsed.logoDataBase64 === 'string' && parsed.logoDataBase64.length > 0
          ? parsed.logoDataBase64
          : undefined,
      logoMimeType:
        typeof parsed.logoMimeType === 'string' && parsed.logoMimeType.length > 0
          ? parsed.logoMimeType
          : undefined,
    };
  } catch {
    return { invoiceFooterNote: '' };
  }
}

function serializeDocumentSettings(settings: ParsedDocumentSettings): string {
  const payload: Record<string, string> = {
    invoiceFooterNote: settings.invoiceFooterNote,
  };
  if (settings.logoDataBase64 && settings.logoMimeType) {
    payload.logoDataBase64 = settings.logoDataBase64;
    payload.logoMimeType = settings.logoMimeType;
  }
  return JSON.stringify(payload);
}

function shouldUseLocalDisk(db: AppDatabase): boolean {
  const env = getAppEnv();
  return !env.isRemoteDatabase && !isRemoteDatabaseInstance(db);
}

export async function getBusinessProfile(
  db: AppDatabase,
  workspaceId: string
): Promise<BusinessProfileView> {
  const row = await db
    .select()
    .from(businessProfiles)
    .where(eq(businessProfiles.workspaceId, workspaceId))
    .limit(1)
    .get();
  if (!row) {
    return {
      id: null,
      businessName: '',
      address: '',
      phone: '',
      logoPath: null,
      timezone: 'Asia/Makassar',
      invoiceFooterNote: '',
      updatedAt: null,
    };
  }

  const settings = parseDocumentSettings(row.documentSettings);
  return {
    id: row.id,
    businessName: row.businessName,
    address: row.address,
    phone: row.phone,
    logoPath: row.logoPath,
    timezone: row.timezone,
    invoiceFooterNote: settings.invoiceFooterNote,
    updatedAt: row.updatedAt,
  };
}

export async function upsertBusinessProfile(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  input: UpsertBusinessProfileInput
): Promise<BusinessProfileView> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(businessProfiles)
      .where(eq(businessProfiles.workspaceId, workspaceId))
      .limit(1)
      .get();
    if (!existing) {
      const id = randomUUID();
      const documentSettings = serializeDocumentSettings({
        invoiceFooterNote: input.invoiceFooterNote,
      });
      await tx
        .insert(businessProfiles)
        .values({
          id,
          workspaceId,
          businessName: input.businessName,
          address: input.address,
          phone: input.phone,
          logoPath: null,
          timezone: input.timezone,
          documentSettings,
          createdAt: now,
          updatedAt: now,
        })
        .run();

      await recordAudit(tx, {
        workspaceId,
        userId,
        action: 'BUSINESS_PROFILE_CREATED',
        entityType: 'business_profiles',
        entityId: id,
        afterData: input,
      });
    } else {
      const prevSettings = parseDocumentSettings(existing.documentSettings);
      const documentSettings = serializeDocumentSettings({
        invoiceFooterNote: input.invoiceFooterNote,
        logoDataBase64: prevSettings.logoDataBase64,
        logoMimeType: prevSettings.logoMimeType,
      });

      await tx
        .update(businessProfiles)
        .set({
          businessName: input.businessName,
          address: input.address,
          phone: input.phone,
          timezone: input.timezone,
          documentSettings,
          updatedAt: now,
        })
        .where(
          and(eq(businessProfiles.id, existing.id), eq(businessProfiles.workspaceId, workspaceId))
        )
        .run();

      await recordAudit(tx, {
        workspaceId,
        userId,
        action: 'BUSINESS_PROFILE_UPDATED',
        entityType: 'business_profiles',
        entityId: existing.id,
        beforeData: {
          businessName: existing.businessName,
          address: existing.address,
          phone: existing.phone,
          timezone: existing.timezone,
        },
        afterData: input,
      });
    }
  });

  return getBusinessProfile(db, workspaceId);
}

export async function saveBusinessLogo(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  buffer: Buffer,
  mimeType: string
): Promise<BusinessProfileView> {
  if (buffer.length === 0 || buffer.length > MAX_LOGO_BYTES) {
    throw new ValidationError('Ukuran logo harus antara 1 byte hingga 512 KB.');
  }
  const spec = ALLOWED_LOGO_TYPES[mimeType];
  if (!spec || !spec.checkMagic(buffer)) {
    throw new ValidationError('Format logo harus PNG, JPEG, atau WebP yang valid.');
  }

  const existing = await db
    .select()
    .from(businessProfiles)
    .where(eq(businessProfiles.workspaceId, workspaceId))
    .limit(1)
    .get();
  if (!existing) {
    throw new ValidationError('Simpan nama usaha terlebih dahulu sebelum mengunggah logo.');
  }

  const relativePath = `uploads/${workspaceId}/business-logo.${spec.ext}`;
  const prevSettings = parseDocumentSettings(existing.documentSettings);
  const nextDocumentSettings = serializeDocumentSettings({
    invoiceFooterNote: prevSettings.invoiceFooterNote,
    logoDataBase64: buffer.toString('base64'),
    logoMimeType: mimeType,
  });

  const useLocalDisk = shouldUseLocalDisk(db);
  const env = getAppEnv();
  const storageRoot = path.resolve(env.storageDir);
  let fullPath = '';
  let previousExisted = false;
  let previousBuffer: Buffer | null = null;
  const previousLogoPath =
    existing.logoPath && existing.logoPath !== relativePath ? existing.logoPath : null;

  if (useLocalDisk) {
    const uploadsDir = path.join(storageRoot, 'uploads', workspaceId);
    fs.mkdirSync(uploadsDir, { recursive: true });
    fullPath = path.resolve(storageRoot, relativePath);
    if (!isPathInsideRoot(storageRoot, fullPath)) {
      throw new ValidationError('Lokasi penyimpanan logo tidak valid.');
    }
    previousExisted = fs.existsSync(fullPath);
    previousBuffer = previousExisted ? fs.readFileSync(fullPath) : null;
    fs.writeFileSync(fullPath, buffer);
  }

  const now = nowUtcIso();
  try {
    await runWriteTransaction(db, async (tx) => {
      await tx
        .update(businessProfiles)
        .set({
          logoPath: relativePath,
          documentSettings: nextDocumentSettings,
          updatedAt: now,
        })
        .where(
          and(eq(businessProfiles.id, existing.id), eq(businessProfiles.workspaceId, workspaceId))
        )
        .run();

      await recordAudit(tx, {
        workspaceId,
        userId,
        action: 'BUSINESS_LOGO_UPDATED',
        entityType: 'business_profiles',
        entityId: existing.id,
        afterData: { logoPath: relativePath, byteSize: buffer.length },
      });
    });
  } catch (error) {
    if (useLocalDisk && fullPath) {
      try {
        if (previousBuffer) {
          fs.writeFileSync(fullPath, previousBuffer);
        } else if (!previousExisted && fs.existsSync(fullPath)) {
          fs.unlinkSync(fullPath);
        }
      } catch {
        // Best-effort rollback of logo file on disk
      }
    }
    throw error;
  }

  if (useLocalDisk && previousLogoPath) {
    const previousPath = path.resolve(storageRoot, previousLogoPath);
    if (isPathInsideRoot(storageRoot, previousPath) && fs.existsSync(previousPath)) {
      try {
        fs.unlinkSync(previousPath);
      } catch {
        // Best-effort cleanup of replaced logo file after commit
      }
    }
  }

  return getBusinessProfile(db, workspaceId);
}

export async function removeBusinessLogo(
  db: AppDatabase,
  workspaceId: string,
  userId: string
): Promise<BusinessProfileView> {
  const existing = await db
    .select()
    .from(businessProfiles)
    .where(eq(businessProfiles.workspaceId, workspaceId))
    .limit(1)
    .get();
  if (!existing || !existing.logoPath) {
    return getBusinessProfile(db, workspaceId);
  }

  const prevSettings = parseDocumentSettings(existing.documentSettings);
  const nextDocumentSettings = serializeDocumentSettings({
    invoiceFooterNote: prevSettings.invoiceFooterNote,
  });

  await runWriteTransaction(db, async (tx) => {
    await tx
      .update(businessProfiles)
      .set({
        logoPath: null,
        documentSettings: nextDocumentSettings,
        updatedAt: nowUtcIso(),
      })
      .where(
        and(eq(businessProfiles.id, existing.id), eq(businessProfiles.workspaceId, workspaceId))
      )
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'BUSINESS_LOGO_REMOVED',
      entityType: 'business_profiles',
      entityId: existing.id,
    });
  });

  if (shouldUseLocalDisk(db)) {
    const env = getAppEnv();
    const storageRoot = path.resolve(env.storageDir);
    const fullPath = path.resolve(storageRoot, existing.logoPath);
    if (isPathInsideRoot(storageRoot, fullPath) && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Best-effort cleanup
      }
    }
  }

  return getBusinessProfile(db, workspaceId);
}

export async function readBusinessLogoFile(
  db: AppDatabase,
  workspaceId: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  const row = await db
    .select()
    .from(businessProfiles)
    .where(eq(businessProfiles.workspaceId, workspaceId))
    .limit(1)
    .get();
  if (!row?.logoPath) return null;

  const settings = parseDocumentSettings(row.documentSettings);
  if (settings.logoDataBase64 && settings.logoMimeType) {
    return {
      buffer: Buffer.from(settings.logoDataBase64, 'base64'),
      contentType: settings.logoMimeType,
    };
  }

  if (!shouldUseLocalDisk(db)) {
    return null;
  }

  const env = getAppEnv();
  const storageRoot = path.resolve(env.storageDir);
  const resolved = path.resolve(storageRoot, row.logoPath);
  if (!isPathInsideRoot(storageRoot, resolved) || !fs.existsSync(resolved)) {
    return null;
  }

  const ext = path.extname(resolved).toLowerCase();
  const contentType =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : 'image/jpeg';

  return {
    buffer: fs.readFileSync(resolved),
    contentType,
  };
}
