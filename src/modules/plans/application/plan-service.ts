import { desc, eq, sql } from 'drizzle-orm';
import { runWriteTransaction, type AppDatabase, type AppTransaction } from '@/db';
import {
  consignments,
  partners,
  products,
  users,
  workspaces,
} from '@/db/schema';
import { nowUtcIso } from '@/lib/date';
import { ForbiddenError, NotFoundError } from '@/lib/errors';
import { recordAudit } from '@/modules/audit/application/audit-service';

export type WorkspacePlan = 'FREE' | 'PRO';

export const FREE_PLAN_LIMITS = {
  maxPartners: 2,
  maxProducts: 3,
  maxConsignments: 5,
} as const;

export const PRO_PLAN_PRICE_IDR = 99_000;
export const PRO_PLAN_PRICE_LABEL = 'Rp99.000';

export interface WorkspacePlanSummary {
  workspaceId: string;
  workspaceName: string;
  plan: WorkspacePlan;
  planUpdatedAt: string | null;
  limits: typeof FREE_PLAN_LIMITS | null;
  usage: {
    partners: number;
    products: number;
    consignments: number;
  };
}

export interface SuperAdminWorkspaceRow {
  workspaceId: string;
  workspaceName: string;
  plan: WorkspacePlan;
  planUpdatedAt: string | null;
  createdAt: string;
  ownerName: string | null;
  ownerEmail: string | null;
  usage: {
    partners: number;
    products: number;
    consignments: number;
  };
}

async function getWorkspacePlanRow(
  dbOrTx: AppDatabase | AppTransaction,
  workspaceId: string
): Promise<{ id: string; name: string; plan: WorkspacePlan; planUpdatedAt: string | null }> {
  const ws = await dbOrTx
    .select({
      id: workspaces.id,
      name: workspaces.name,
      plan: workspaces.plan,
      planUpdatedAt: workspaces.planUpdatedAt,
    })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .get();

  if (!ws) {
    throw new NotFoundError('Workspace tidak ditemukan.');
  }

  return ws;
}

export async function getWorkspacePlan(
  db: AppDatabase,
  workspaceId: string
): Promise<WorkspacePlan> {
  const ws = await db
    .select({ plan: workspaces.plan })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .get();
  return ws?.plan ?? 'FREE';
}

export async function getWorkspacePlanSummary(
  db: AppDatabase,
  workspaceId: string
): Promise<WorkspacePlanSummary> {
  const [ws, partnerCountRow, productCountRow, consignmentCountRow] = await Promise.all([
    getWorkspacePlanRow(db, workspaceId),
    db
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(partners)
      .where(eq(partners.workspaceId, workspaceId))
      .get(),
    db
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(products)
      .where(eq(products.workspaceId, workspaceId))
      .get(),
    db
      .select({ cnt: sql<number>`COUNT(*)` })
      .from(consignments)
      .where(eq(consignments.workspaceId, workspaceId))
      .get(),
  ]);

  return {
    workspaceId: ws.id,
    workspaceName: ws.name,
    plan: ws.plan,
    planUpdatedAt: ws.planUpdatedAt,
    limits: ws.plan === 'FREE' ? FREE_PLAN_LIMITS : null,
    usage: {
      partners: Number(partnerCountRow?.cnt ?? 0),
      products: Number(productCountRow?.cnt ?? 0),
      consignments: Number(consignmentCountRow?.cnt ?? 0),
    },
  };
}

export async function assertCanCreatePartner(
  dbOrTx: AppDatabase | AppTransaction,
  workspaceId: string
): Promise<void> {
  const ws = await getWorkspacePlanRow(dbOrTx, workspaceId);
  if (ws.plan === 'PRO') return;

  const row = await dbOrTx
    .select({ cnt: sql<number>`COUNT(*)` })
    .from(partners)
    .where(eq(partners.workspaceId, workspaceId))
    .get();
  const count = Number(row?.cnt ?? 0);

  if (count >= FREE_PLAN_LIMITS.maxPartners) {
    throw new ForbiddenError(
      `Paket Gratis maksimal ${FREE_PLAN_LIMITS.maxPartners} toko mitra. Upgrade ke Paket Pro (${PRO_PLAN_PRICE_LABEL} sekali beli) untuk menambah toko mitra tanpa batas.`
    );
  }
}

export async function assertCanCreateProduct(
  dbOrTx: AppDatabase | AppTransaction,
  workspaceId: string
): Promise<void> {
  const ws = await getWorkspacePlanRow(dbOrTx, workspaceId);
  if (ws.plan === 'PRO') return;

  const row = await dbOrTx
    .select({ cnt: sql<number>`COUNT(*)` })
    .from(products)
    .where(eq(products.workspaceId, workspaceId))
    .get();
  const count = Number(row?.cnt ?? 0);

  if (count >= FREE_PLAN_LIMITS.maxProducts) {
    throw new ForbiddenError(
      `Paket Gratis maksimal ${FREE_PLAN_LIMITS.maxProducts} produk. Upgrade ke Paket Pro (${PRO_PLAN_PRICE_LABEL} sekali beli) untuk menambah produk tanpa batas.`
    );
  }
}

export async function assertCanCreateConsignments(
  dbOrTx: AppDatabase | AppTransaction,
  workspaceId: string,
  addingCount = 1
): Promise<void> {
  const ws = await getWorkspacePlanRow(dbOrTx, workspaceId);
  if (ws.plan === 'PRO') return;

  const row = await dbOrTx
    .select({ cnt: sql<number>`COUNT(*)` })
    .from(consignments)
    .where(eq(consignments.workspaceId, workspaceId))
    .get();
  const count = Number(row?.cnt ?? 0);

  if (count + addingCount > FREE_PLAN_LIMITS.maxConsignments) {
    throw new ForbiddenError(
      `Paket Gratis maksimal ${FREE_PLAN_LIMITS.maxConsignments} transaksi penitipan. Upgrade ke Paket Pro (${PRO_PLAN_PRICE_LABEL} sekali beli) untuk transaksi tanpa batas.`
    );
  }
}

export async function listAllWorkspacesForSuperAdmin(
  db: AppDatabase
): Promise<SuperAdminWorkspaceRow[]> {
  const [wsRows, userRows, partnerCounts, productCounts, consignmentCounts] = await Promise.all([
    db.select().from(workspaces).orderBy(desc(workspaces.createdAt)).all(),
    db
      .select({
        workspaceId: users.workspaceId,
        name: users.name,
        email: users.email,
      })
      .from(users)
      .all(),
    db
      .select({
        workspaceId: partners.workspaceId,
        cnt: sql<number>`COUNT(*)`,
      })
      .from(partners)
      .groupBy(partners.workspaceId)
      .all(),
    db
      .select({
        workspaceId: products.workspaceId,
        cnt: sql<number>`COUNT(*)`,
      })
      .from(products)
      .groupBy(products.workspaceId)
      .all(),
    db
      .select({
        workspaceId: consignments.workspaceId,
        cnt: sql<number>`COUNT(*)`,
      })
      .from(consignments)
      .groupBy(consignments.workspaceId)
      .all(),
  ]);

  const ownerByWs = new Map<string, { name: string; email: string }>();
  for (const u of userRows) {
    if (!ownerByWs.has(u.workspaceId)) {
      ownerByWs.set(u.workspaceId, { name: u.name, email: u.email });
    }
  }
  const partnerMap = new Map(partnerCounts.map((r) => [r.workspaceId, Number(r.cnt)]));
  const productMap = new Map(productCounts.map((r) => [r.workspaceId, Number(r.cnt)]));
  const consignmentMap = new Map(consignmentCounts.map((r) => [r.workspaceId, Number(r.cnt)]));

  return wsRows.map((ws) => {
    const owner = ownerByWs.get(ws.id);
    return {
      workspaceId: ws.id,
      workspaceName: ws.name,
      plan: ws.plan,
      planUpdatedAt: ws.planUpdatedAt,
      createdAt: ws.createdAt,
      ownerName: owner?.name ?? null,
      ownerEmail: owner?.email ?? null,
      usage: {
        partners: partnerMap.get(ws.id) ?? 0,
        products: productMap.get(ws.id) ?? 0,
        consignments: consignmentMap.get(ws.id) ?? 0,
      },
    };
  });
}

export async function setWorkspacePlan(
  db: AppDatabase,
  actorUserId: string | null,
  targetWorkspaceId: string,
  plan: WorkspacePlan
): Promise<{ workspaceId: string; plan: WorkspacePlan; planUpdatedAt: string }> {
  const now = nowUtcIso();

  await runWriteTransaction(db, async (tx) => {
    const existing = await getWorkspacePlanRow(tx, targetWorkspaceId);

    await tx
      .update(workspaces)
      .set({
        plan,
        planUpdatedAt: now,
        updatedAt: now,
      })
      .where(eq(workspaces.id, targetWorkspaceId))
      .run();

    await recordAudit(tx, {
      workspaceId: targetWorkspaceId,
      userId: actorUserId,
      action: 'WORKSPACE_PLAN_UPDATED',
      entityType: 'workspaces',
      entityId: targetWorkspaceId,
      beforeData: { plan: existing.plan },
      afterData: { plan },
    });
  });

  return {
    workspaceId: targetWorkspaceId,
    plan,
    planUpdatedAt: now,
  };
}
