import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { setPartnerActive } from '@/modules/partners/application/partner-service';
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
    const partner = await setPartnerActive(db, workspaceId, user.id, id, input.isActive);
    return NextResponse.json({ partner });
  } catch (error) {
    return jsonError(error);
  }
}
