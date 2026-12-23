import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireSuperAdminApi } from '@/modules/auth/infrastructure/session-cookie';
import {
  listAllWorkspacesForSuperAdmin,
  setWorkspacePlan,
} from '@/modules/plans/application/plan-service';

const updatePlanSchema = z.object({
  workspaceId: z.string().min(1, 'ID workspace wajib diisi'),
  plan: z.enum(['FREE', 'PRO']),
});

export async function GET() {
  try {
    const { db } = await requireSuperAdminApi();
    const workspaces = await listAllWorkspacesForSuperAdmin(db);
    return NextResponse.json({ workspaces });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { db, user } = await requireSuperAdminApi();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(updatePlanSchema, body);
    const updated = await setWorkspacePlan(db, user.id, input.workspaceId, input.plan);
    return NextResponse.json({ updated });
  } catch (error) {
    return jsonError(error);
  }
}
