import { NextRequest, NextResponse } from 'next/server';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { readDocumentFile } from '@/modules/documents/application/document-service';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { db, workspaceId } = await requireApiAdmin();
    const { id } = await context.params;
    const { record, buffer } = await readDocumentFile(db, workspaceId, id);
    const download = request.nextUrl.searchParams.get('download') === '1';
    const safeFileName = record.fileName.replace(/[\r\n"\\]/g, '_');

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Length': String(buffer.length),
        'Content-Disposition': `${download ? 'attachment' : 'inline'}; filename="${safeFileName}"`,
        'Cache-Control': 'private, no-store, max-age=0',
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
