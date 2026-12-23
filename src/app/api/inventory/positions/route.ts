import { NextRequest, NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { getInventoryPositions } from '@/modules/inventory/application/inventory-service';

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const params = request.nextUrl.searchParams;
    const partnerId = params.get('partnerId') || undefined;
    const productId = params.get('productId') || undefined;
    const search = params.get('search') || undefined;
    const onlyNonZero = params.get('onlyNonZero') === 'true';

    const result = await getInventoryPositions(db, workspaceId, {
      partnerId,
      productId,
      search,
      onlyNonZero,
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
