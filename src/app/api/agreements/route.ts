import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  createAgreementVersion,
  listAgreements,
} from '@/modules/agreements/application/agreement-service';
import { createAgreementVersionSchema } from '@/modules/agreements/domain/validation';

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const partnerId = request.nextUrl.searchParams.get('partnerId') ?? undefined;
    const activeOnly = request.nextUrl.searchParams.get('activeOnly') === 'true';
    const agreements = await listAgreements(db, workspaceId, { partnerId, activeOnly });
    return NextResponse.json({ agreements });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(createAgreementVersionSchema, body);
    const agreement = await createAgreementVersion(db, workspaceId, user.id, input);
    return NextResponse.json({ agreement }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
