import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { setProductActive } from '@/modules/products/application/product-service';
import { toggleActiveSchema } from '@/modules/products/domain/validation';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(toggleActiveSchema, body);
    const product = await setProductActive(db, workspaceId, user.id, id, input.isActive);
    return NextResponse.json({ product });
  } catch (error) {
    return jsonError(error);
  }
}
