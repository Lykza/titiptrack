import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getOperationalFinancialReport } from '@/modules/reporting/application/reporting-service';

const reportQuerySchema = z
  .object({
    partnerId: z.string().uuid('ID toko mitra tidak valid').optional(),
    dateFrom: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal mulai wajib format YYYY-MM-DD')
      .optional(),
    dateTo: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal akhir wajib format YYYY-MM-DD')
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.dateFrom && data.dateTo && data.dateTo < data.dateFrom) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateTo'],
        message: 'Tanggal akhir tidak boleh sebelum tanggal mulai.',
      });
    }
  });

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const params = request.nextUrl.searchParams;
    const filter = parseWithSchema(reportQuerySchema, {
      partnerId: params.get('partnerId') || undefined,
      dateFrom: params.get('dateFrom') || undefined,
      dateTo: params.get('dateTo') || undefined,
    });

    const report = await getOperationalFinancialReport(db, workspaceId, filter);
    return NextResponse.json({ report });
  } catch (error) {
    return jsonError(error);
  }
}
