import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { listStockLedger } from '@/modules/inventory/application/inventory-service';

const ledgerQuerySchema = z
  .object({
    partnerId: z.string().uuid().optional(),
    productId: z.string().uuid().optional(),
    location: z.enum(['PRODUCER', 'PARTNER', 'RETURN_TRANSIT']).optional(),
    sourceType: z
      .enum([
        'CONSIGNMENT',
        'CONSIGNMENT_REVERSAL',
        'RECONCILIATION_SALE',
        'RECONCILIATION_DAMAGED',
        'RECONCILIATION_LOST',
        'RECONCILIATION_REVERSAL',
        'RETURN_TRANSIT_IN',
        'RETURN_RECEIVED',
        'ADJUSTMENT',
      ])
      .optional(),
    dateFrom: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal mulai harus YYYY-MM-DD')
      .optional(),
    dateTo: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal akhir harus YYYY-MM-DD')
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
    const filter = parseWithSchema(ledgerQuerySchema, {
      partnerId: params.get('partnerId') || undefined,
      productId: params.get('productId') || undefined,
      location: params.get('location') || undefined,
      sourceType: params.get('sourceType') || undefined,
      dateFrom: params.get('dateFrom') || undefined,
      dateTo: params.get('dateTo') || undefined,
    });

    const entries = await listStockLedger(db, workspaceId, filter);
    return NextResponse.json({ entries });
  } catch (error) {
    return jsonError(error);
  }
}
