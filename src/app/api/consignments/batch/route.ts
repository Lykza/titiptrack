import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { createBatchConsignments } from '@/modules/consignments/application/consignment-service';
import { createBatchConsignmentsSchema } from '@/modules/consignments/domain/validation';

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(createBatchConsignmentsSchema, body);
    const consignments = await createBatchConsignments(db, workspaceId, user.id, input);
    return NextResponse.json({ consignments }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
