import { NextRequest, NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  generatePartnerPortalToken,
  revokePartnerPortalToken,
} from '@/modules/partners/application/portal-service';

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const result = await generatePartnerPortalToken(db, workspaceId, user.id, id);
    return NextResponse.json(result);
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
    await revokePartnerPortalToken(db, workspaceId, user.id, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return jsonError(error);
  }
}
