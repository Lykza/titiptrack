import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  generateInvoicePdf,
  generateReconciliationPdf,
  listDocumentsForEntity,
} from '@/modules/documents/application/document-service';

const entityQuerySchema = z.object({
  entityType: z.enum(['invoices', 'reconciliations']),
  entityId: z.string().uuid('ID entitas tidak valid'),
});

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const parsed = parseWithSchema(entityQuerySchema, {
      entityType: request.nextUrl.searchParams.get('entityType') ?? '',
      entityId: request.nextUrl.searchParams.get('entityId') ?? '',
    });
    const documents = await listDocumentsForEntity(db, workspaceId, parsed.entityType, parsed.entityId);
    return NextResponse.json({ documents });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(entityQuerySchema, body);

    const document =
      input.entityType === 'invoices'
        ? await generateInvoicePdf(db, workspaceId, user.id, input.entityId)
        : await generateReconciliationPdf(db, workspaceId, user.id, input.entityId);

    return NextResponse.json({ document }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
