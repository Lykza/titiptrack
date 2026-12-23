import { NextRequest, NextResponse } from 'next/server';
import { todayBusinessDate } from '@/lib/date';
import { ValidationError } from '@/lib/errors';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { previewProductDistributionTerms } from '@/modules/consignments/application/consignment-service';

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const productId = request.nextUrl.searchParams.get('productId');
    const date = request.nextUrl.searchParams.get('date') || todayBusinessDate();

    if (!productId) {
      throw new ValidationError('Parameter productId wajib diisi.');
    }

    const preview = await previewProductDistributionTerms(db, workspaceId, productId, date);
    return NextResponse.json(preview);
  } catch (error) {
    return jsonError(error);
  }
}
