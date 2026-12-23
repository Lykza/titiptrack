import { NextRequest, NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { deactivatePartnerProductOverride } from '@/modules/agreements/application/agreement-service';

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    await deactivatePartnerProductOverride(db, workspaceId, user.id, id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return jsonError(error);
  }
}
