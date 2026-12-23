import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listBillableReconciliations } from '@/modules/finance/application/invoice-service';

const querySchema = z.object({
  partnerId: z.string().uuid('ID toko mitra tidak valid'),
});

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const parsed = parseWithSchema(querySchema, {
      partnerId: request.nextUrl.searchParams.get('partnerId') ?? '',
    });
    const result = await listBillableReconciliations(db, workspaceId, parsed.partnerId);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
