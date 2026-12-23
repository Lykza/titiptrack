import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { prepareReconciliation } from '@/modules/reconciliations/application/reconciliation-service';

const prepareQuerySchema = z.object({
  partnerId: z.string().uuid('ID toko mitra tidak valid'),
  periodEnd: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal akhir wajib format YYYY-MM-DD')
    .optional(),
});

function todayWitaDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const parsed = parseWithSchema(prepareQuerySchema, {
      partnerId: request.nextUrl.searchParams.get('partnerId') ?? '',
      periodEnd: request.nextUrl.searchParams.get('periodEnd') || undefined,
    });

    const prepared = await prepareReconciliation(
      db,
      workspaceId,
      parsed.partnerId,
      parsed.periodEnd ?? todayWitaDate()
    );
    return NextResponse.json(prepared);
  } catch (error) {
    return jsonError(error);
  }
}
