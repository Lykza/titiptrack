import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  getBusinessProfile,
  upsertBusinessProfile,
} from '@/modules/business-profile/application/business-profile-service';
import { upsertBusinessProfileSchema } from '@/modules/business-profile/domain/validation';

export async function GET() {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const profile = await getBusinessProfile(db, workspaceId);
    return NextResponse.json({ profile });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(upsertBusinessProfileSchema, body);
    const profile = await upsertBusinessProfile(db, workspaceId, user.id, input);
    return NextResponse.json({ profile });
  } catch (error) {
    return jsonError(error);
  }
}
