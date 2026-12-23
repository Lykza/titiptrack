import { NextRequest, NextResponse } from 'next/server';
import { jsonError, parseWithSchema } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { createPartner, listPartners } from '@/modules/partners/application/partner-service';
import { partnerFormSchema } from '@/modules/partners/domain/validation';

export async function GET(request: NextRequest) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const { searchParams } = request.nextUrl;
    const search = searchParams.get('search') ?? undefined;
    const statusParam = searchParams.get('status');
    const status =
      statusParam === 'ACTIVE' || statusParam === 'INACTIVE' ? statusParam : 'ALL';

    const items = await listPartners(db, workspaceId, { search, status });
    return NextResponse.json({ partners: items });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const body = await request.json().catch(() => null);
    const input = parseWithSchema(partnerFormSchema, body);
    const partner = await createPartner(db, workspaceId, user.id, input);
    return NextResponse.json({ partner }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
