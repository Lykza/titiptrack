import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { runWriteTransaction, type AppDatabase } from '@/db';
import { businessProfiles, partners, users, type PartnerRecord } from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { NotFoundError } from '@/lib/errors';
import { recordAudit } from '@/modules/audit/application/audit-service';
import { listConsignments } from '@/modules/consignments/application/consignment-service';
import { listInvoices } from '@/modules/finance/application/invoice-service';
import { getInventoryPositions } from '@/modules/inventory/application/inventory-service';
import {
  createReconciliation,
  listReconciliations,
} from '@/modules/reconciliations/application/reconciliation-service';
import {
  listReturns,
  reportStandaloneReturn,
} from '@/modules/returns/application/return-service';

export const portalReturnSchema = z.object({
  productId: z.string().uuid('Produk tidak valid'),
  quantity: z.coerce.number().int().min(1, 'Jumlah retur minimal 1'),
  condition: z.string().trim().min(2, 'Kondisi barang wajib diisi').max(120),
  notes: z.string().trim().max(300).default(''),
});

export const portalReconciliationSchema = z.object({
  periodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal mulai harus YYYY-MM-DD'),
  periodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal akhir harus YYYY-MM-DD'),
  notes: z.string().trim().max(300).default(''),
  items: z
    .array(
      z.object({
        productId: z.string().uuid('Produk tidak valid'),
        physicalRemaining: z.coerce.number().int().min(0, 'Sisa fisik minimal 0'),
        returnedQuantity: z.coerce.number().int().min(0, 'Jumlah retur minimal 0').default(0),
        damagedQuantity: z.coerce.number().int().min(0, 'Jumlah rusak minimal 0').default(0),
        lostQuantity: z.coerce.number().int().min(0, 'Jumlah hilang minimal 0').default(0),
        returnCondition: z.string().trim().max(120).default('Baik'),
        lineNotes: z.string().trim().max(200).default(''),
      })
    )
    .min(1, 'Minimal 1 produk wajib dilaporkan'),
});

export type PortalReturnInput = z.infer<typeof portalReturnSchema>;
export type PortalReconciliationInput = z.infer<typeof portalReconciliationSchema>;

export interface PartnerPortalView {
  businessName: string;
  businessPhone: string;
  partner: {
    id: string;
    name: string;
    address: string;
    whatsappNumber: string;
  };
  stockPositions: {
    productId: string;
    productName: string;
    productUnit: string;
    partnerQuantity: number;
    returnTransitQuantity: number;
  }[];
  recentConsignments: {
    id: string;
    referenceNumber: string | null;
    consignmentDate: string;
    status: string;
    totalQuantity: number;
  }[];
  recentReconciliations: {
    id: string;
    referenceNumber: string | null;
    periodStart: string;
    periodEnd: string;
    status: string;
    totalSoldQuantity: number;
    totalObligation: number;
  }[];
  recentInvoices: {
    id: string;
    invoiceNumber: string | null;
    issueDate: string;
    dueDate: string | null;
    totalAmount: number;
    outstandingAmount: number;
    status: string;
  }[];
  recentReturns: {
    id: string;
    productName: string;
    productUnit: string;
    quantity: number;
    condition: string;
    status: string;
    reportedAt: string;
  }[];
}

const PORTAL_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createPortalCodeCandidate(): string {
  const bytes = randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += PORTAL_CODE_CHARS[bytes[i]! % PORTAL_CODE_CHARS.length]!;
  }
  return out;
}

export async function generatePartnerPortalToken(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  partnerId: string
): Promise<{ portalToken: string; portalCode: string; portalTokenUpdatedAt: string }> {
  const token = randomBytes(24).toString('base64url');
  const now = nowUtcIso();
  let portalCode = createPortalCodeCandidate();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(partners)
      .where(and(eq(partners.id, partnerId), eq(partners.workspaceId, workspaceId)))
      .get();

    if (!existing) {
      throw new NotFoundError('Toko mitra tidak ditemukan.');
    }

    // Ensure portalCode uniqueness
    for (let attempt = 0; attempt < 5; attempt++) {
      const collision = await tx
        .select({ id: partners.id })
        .from(partners)
        .where(eq(partners.portalCode, portalCode))
        .get();
      if (!collision) break;
      portalCode = createPortalCodeCandidate();
    }

    await tx
      .update(partners)
      .set({
        portalToken: token,
        portalCode,
        portalTokenUpdatedAt: now,
        updatedAt: now,
      })
      .where(and(eq(partners.id, partnerId), eq(partners.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PARTNER_PORTAL_LINK_UPDATED',
      entityType: 'partners',
      entityId: partnerId,
      afterData: { partnerName: existing.name },
    });
  });

  return { portalToken: token, portalCode, portalTokenUpdatedAt: now };
}

export async function revokePartnerPortalToken(
  db: AppDatabase,
  workspaceId: string,
  userId: string,
  partnerId: string
): Promise<void> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await tx
      .select()
      .from(partners)
      .where(and(eq(partners.id, partnerId), eq(partners.workspaceId, workspaceId)))
      .get();

    if (!existing) {
      throw new NotFoundError('Toko mitra tidak ditemukan.');
    }

    await tx
      .update(partners)
      .set({
        portalToken: null,
        portalCode: null,
        portalTokenUpdatedAt: now,
        updatedAt: now,
      })
      .where(and(eq(partners.id, partnerId), eq(partners.workspaceId, workspaceId)))
      .run();

    await recordAudit(tx, {
      workspaceId,
      userId,
      action: 'PARTNER_PORTAL_LINK_REVOKED',
      entityType: 'partners',
      entityId: partnerId,
      afterData: { partnerName: existing.name },
    });
  });
}

export async function findWorkspaceOwnerUserId(
  db: AppDatabase,
  workspaceId: string
): Promise<string> {
  const owner = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.workspaceId, workspaceId))
    .limit(1)
    .get();

  if (!owner) {
    throw new NotFoundError('Workspace produsen tidak ditemukan.');
  }

  return owner.id;
}

async function resolvePartnerByToken(
  db: AppDatabase,
  token: string
): Promise<{ partner: PartnerRecord; workspaceId: string; ownerUserId: string }> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new NotFoundError('Link portal toko mitra tidak valid.');
  }

  const partner = await db
    .select()
    .from(partners)
    .where(eq(partners.portalToken, cleanToken))
    .get();

  if (!partner || !partner.isActive) {
    throw new NotFoundError(
      'Link portal toko mitra tidak ditemukan, sudah dinonaktifkan, atau toko sedang nonaktif.'
    );
  }

  const ownerUserId = await findWorkspaceOwnerUserId(db, partner.workspaceId);

  return {
    partner,
    workspaceId: partner.workspaceId,
    ownerUserId,
  };
}

export async function getPartnerPortalViewByPartner(
  db: AppDatabase,
  partner: PartnerRecord
): Promise<PartnerPortalView> {
  const workspaceId = partner.workspaceId;

  const [profile, inventory, consignments, reconciliations, invoices, returns] = await Promise.all([
    db
      .select({
        businessName: businessProfiles.businessName,
        phone: businessProfiles.phone,
      })
      .from(businessProfiles)
      .where(eq(businessProfiles.workspaceId, workspaceId))
      .get(),
    getInventoryPositions(db, workspaceId, { partnerId: partner.id }),
    listConsignments(db, workspaceId, { partnerId: partner.id }),
    listReconciliations(db, workspaceId, { partnerId: partner.id }),
    listInvoices(db, workspaceId, { partnerId: partner.id }),
    listReturns(db, workspaceId, { partnerId: partner.id }),
  ]);

  return {
    businessName: profile?.businessName || 'Produsen TitipTrack',
    businessPhone: profile?.phone || '',
    partner: {
      id: partner.id,
      name: partner.name,
      address: partner.address,
      whatsappNumber: partner.whatsappNumber,
    },
    stockPositions: inventory.partnerPositions
      .filter((p) => p.partnerQuantity > 0 || p.returnTransitQuantity > 0)
      .map((p) => ({
        productId: p.productId,
        productName: p.productName,
        productUnit: p.productUnit,
        partnerQuantity: p.partnerQuantity,
        returnTransitQuantity: p.returnTransitQuantity,
      })),
    recentConsignments: consignments
      .filter((c) => c.status !== 'DRAFT' && c.status !== 'CANCELLED')
      .slice(0, 8)
      .map((c) => ({
        id: c.id,
        referenceNumber: c.referenceNumber,
        consignmentDate: c.consignmentDate,
        status: c.status,
        totalQuantity: c.totalQuantity,
      })),
    recentReconciliations: reconciliations
      .filter((r) => r.status !== 'CANCELLED')
      .slice(0, 8)
      .map((r) => ({
        id: r.id,
        referenceNumber: r.referenceNumber,
        periodStart: r.periodStart,
        periodEnd: r.periodEnd,
        status: r.status,
        totalSoldQuantity: r.totalSoldQuantity,
        totalObligation: r.totalObligation,
      })),
    recentInvoices: invoices
      .filter((i) => i.status !== 'DRAFT' && i.status !== 'VOIDED')
      .slice(0, 8)
      .map((i) => ({
        id: i.id,
        invoiceNumber: i.invoiceNumber,
        issueDate: i.issueDate,
        dueDate: i.dueDate,
        totalAmount: i.totalAmount,
        outstandingAmount: i.outstandingAmount,
        status: i.status,
      })),
    recentReturns: returns.slice(0, 8).map((r) => ({
      id: r.id,
      productName: r.productName,
      productUnit: r.productUnit,
      quantity: r.quantity,
      condition: r.condition,
      status: r.status,
      reportedAt: r.reportedAt,
    })),
  };
}

export async function getPartnerPortalView(
  db: AppDatabase,
  token: string
): Promise<PartnerPortalView> {
  const { partner } = await resolvePartnerByToken(db, token);
  return getPartnerPortalViewByPartner(db, partner);
}

export async function submitPartnerPortalReturnByPartner(
  db: AppDatabase,
  partner: PartnerRecord,
  ownerUserId: string,
  input: PortalReturnInput
) {
  const note = input.notes.trim()
    ? `[Portal Mitra] ${input.notes.trim()}`
    : '[Portal Mitra] Pengajuan retur oleh toko mitra';

  return reportStandaloneReturn(db, partner.workspaceId, ownerUserId, {
    partnerId: partner.id,
    productId: input.productId,
    quantity: input.quantity,
    condition: input.condition,
    notes: note,
  });
}

export async function submitPartnerPortalReconciliationByPartner(
  db: AppDatabase,
  partner: PartnerRecord,
  ownerUserId: string,
  input: PortalReconciliationInput
) {
  const note = input.notes.trim()
    ? `[Portal Mitra] ${input.notes.trim()}`
    : '[Portal Mitra] Laporan stok oleh toko mitra (menunggu konfirmasi produsen)';

  return createReconciliation(db, partner.workspaceId, ownerUserId, {
    partnerId: partner.id,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    notes: note,
    finalizeImmediately: false,
    items: input.items,
  });
}

export async function submitPartnerPortalReturn(
  db: AppDatabase,
  token: string,
  input: PortalReturnInput
) {
  const { partner, ownerUserId } = await resolvePartnerByToken(db, token);
  return submitPartnerPortalReturnByPartner(db, partner, ownerUserId, input);
}

export async function submitPartnerPortalReconciliation(
  db: AppDatabase,
  token: string,
  input: PortalReconciliationInput
) {
  const { partner, ownerUserId } = await resolvePartnerByToken(db, token);
  return submitPartnerPortalReconciliationByPartner(db, partner, ownerUserId, input);
}
