import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  deletePartner,
  getPartnerDetail,
  updatePartner,
} from '@/modules/partners/application/partner-service';
import { partnerFormSchema } from '@/modules/partners/domain/validation';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const detail = await getPartnerDetail(db, workspaceId, id);
    return NextResponse.json(detail);
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(partnerFormSchema, body);
    const partner = await updatePartner(db, workspaceId, user.id, id, input);
    return NextResponse.json({ partner });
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
    await deletePartner(db, workspaceId, user.id, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return jsonError(error);
  }
}
