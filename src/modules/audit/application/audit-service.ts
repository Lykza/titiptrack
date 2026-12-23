import { randomUUID } from 'node:crypto';
import { auditLogs } from '@/db/schema';
import type { AppDatabase, AppTransaction } from '@/db';
import { nowUtcIso } from '@/lib/date';

export interface RecordAuditInput {
  workspaceId: string;
  userId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeData?: unknown;
  afterData?: unknown;
  reason?: string | null;
}

/**
 * Append-only audit writer. Pass `tx` when called inside a business transaction
 * so audit entries commit or roll back atomically with the business state change.
 */
export async function recordAudit(
  dbOrTx: AppDatabase | AppTransaction,
  input: RecordAuditInput
): Promise<string> {
  const id = randomUUID();
  await dbOrTx
    .insert(auditLogs)
    .values({
      id,
      workspaceId: input.workspaceId,
      userId: input.userId,
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      beforeData: input.beforeData !== undefined ? JSON.stringify(input.beforeData) : null,
      afterData: input.afterData !== undefined ? JSON.stringify(input.afterData) : null,
      reason: input.reason ?? null,
      createdAt: nowUtcIso(),
    })
    .run();

  return id;
}
