import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { previewConsignmentTerms } from '@/modules/consignments/application/consignment-service';

const previewQuerySchema = z.object({
  partnerId: z.string().uuid('ID toko mitra tidak valid'),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal wajib format YYYY-MM-DD')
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
    const parsed = parseWithSchema(previewQuerySchema, {
      partnerId: request.nextUrl.searchParams.get('partnerId') ?? '',
      date: request.nextUrl.searchParams.get('date') || undefined,
    });

    const preview = await previewConsignmentTerms(
      db,
      workspaceId,
      parsed.partnerId,
      parsed.date ?? todayWitaDate()
    );
    return NextResponse.json(preview);
  } catch (error) {
    return jsonError(error);
  }
}
