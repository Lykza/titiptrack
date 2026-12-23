import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { createProduct, listProducts } from '@/modules/products/application/product-service';
import { productFormSchema } from '@/modules/products/domain/validation';

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const { searchParams } = request.nextUrl;
    const search = searchParams.get('search') ?? undefined;
    const statusParam = searchParams.get('status');
    const status =
      statusParam === 'ACTIVE' || statusParam === 'INACTIVE' ? statusParam : 'ALL';

    const items = await listProducts(db, workspaceId, { search, status });
    return NextResponse.json({ products: items });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(productFormSchema, body);
    const product = await createProduct(db, workspaceId, user.id, input);
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
