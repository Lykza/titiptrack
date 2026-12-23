import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { deleteProduct, updateProduct } from '@/modules/products/application/product-service';
import { productFormSchema } from '@/modules/products/domain/validation';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(productFormSchema, body);
    const product = await updateProduct(db, workspaceId, user.id, id, input);
    return NextResponse.json({ product });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    await deleteProduct(db, workspaceId, user.id, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return jsonError(error);
  }
}
