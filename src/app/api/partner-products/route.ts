import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  listActivePartnerProductOverrides,
  upsertPartnerProductOverride,
} from '@/modules/agreements/application/agreement-service';
import { upsertPartnerProductSchema } from '@/modules/agreements/domain/validation';

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const partnerId = request.nextUrl.searchParams.get('partnerId') || undefined;
    const productId = request.nextUrl.searchParams.get('productId') || undefined;
    const overrides = await listActivePartnerProductOverrides(db, workspaceId, { partnerId, productId });
    return NextResponse.json({ overrides });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(upsertPartnerProductSchema, body);
    const override = await upsertPartnerProductOverride(db, workspaceId, user.id, input);
    return NextResponse.json({ override }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
