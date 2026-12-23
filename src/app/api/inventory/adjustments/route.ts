import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { createStockAdjustment } from '@/modules/inventory/application/inventory-service';
import { createStockAdjustmentSchema } from '@/modules/inventory/domain/validation';

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(createStockAdjustmentSchema, body);
    const entry = await createStockAdjustment(db, workspaceId, user.id, input);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
