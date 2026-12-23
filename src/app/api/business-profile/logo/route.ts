import { NextRequest, NextResponse } from 'next/server';
import { ValidationError } from '@/lib/errors';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import {
  MAX_LOGO_BYTES,
  readBusinessLogoFile,
  removeBusinessLogo,
  saveBusinessLogo,
} from '@/modules/business-profile/application/business-profile-service';

export async function GET() {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const file = await readBusinessLogoFile(db, workspaceId);
    if (!file) {
      return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Logo belum diunggah.' } }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        'Content-Type': file.contentType,
        'Cache-Control': 'private, no-store',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const formData = await request.formData().catch(() => null);
    const file = formData?.get('file');
    if (!(file instanceof File)) {
      throw new ValidationError('File logo wajib dipilih.');
    }
    if (file.size === 0 || file.size > MAX_LOGO_BYTES) {
      throw new ValidationError('Ukuran logo harus antara 1 byte hingga 512 KB.');
    }

    const arrayBuffer = await file.arrayBuffer();
    const profile = await saveBusinessLogo(db, workspaceId, user.id, Buffer.from(arrayBuffer), file.type);
    return NextResponse.json({ profile });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE() {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const profile = await removeBusinessLogo(db, workspaceId, user.id);
    return NextResponse.json({ profile });
  } catch (error) {
    return jsonError(error);
  }
}
