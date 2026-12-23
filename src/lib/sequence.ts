import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { documentSequences } from '@/db/schema';
import type { AppDatabase, AppTransaction } from '@/db';
import { getBusinessYearMonth, nowUtcIso } from './date';

export type DocumentPrefix = 'TTP' | 'REK' | 'INV' | 'PAY';

/**
 * Generate sequential monthly document number per workspace inside the caller's
 * transaction (e.g. TTP-202612-0001) using an atomic upsert so concurrent
 * requests cannot collide across or within workspaces.
 */
export async function nextDocumentNumber(
  tx: AppDatabase | AppTransaction,
  workspaceId: string,
  prefix: DocumentPrefix,
  date: Date = new Date()
): Promise<string> {
  const yearMonth = getBusinessYearMonth(date);
  const now = nowUtcIso();

  const updated = await tx
    .insert(documentSequences)
    .values({
      id: randomUUID(),
      workspaceId,
      prefix,
      yearMonth,
      lastValue: 1,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [
        documentSequences.workspaceId,
        documentSequences.prefix,
        documentSequences.yearMonth,
      ],
      set: {
        lastValue: sql`${documentSequences.lastValue} + 1`,
        updatedAt: now,
      },
    })
    .returning({ lastValue: documentSequences.lastValue })
    .get();

  return `${prefix}-${yearMonth}-${String(updated.lastValue).padStart(4, '0')}`;
}
