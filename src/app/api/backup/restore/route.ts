import { NextRequest, NextResponse } from 'next/server';
import { ValidationError } from '@/lib/errors';
import { jsonError } from '@/lib/http';
import { requireApiAdmin } from '@/modules/auth/infrastructure/session-cookie';
import { restoreBackupBundle } from '@/modules/backup/application/backup-service';

const MAX_BACKUP_BYTES = 15 * 1024 * 1024;

async function readTextWithLimit(request: NextRequest, maxBytes: number): Promise<string> {
  if (!request.body) {
    return '';
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ValidationError('Ukuran berkas backup melebihi batas maksimum 15 MB.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  return Buffer.concat(chunks).toString('utf8');
}

export async function POST(request: NextRequest) {
  try {
    const { db, user, workspaceId } = await requireApiAdmin();
    const contentLength = Number(request.headers.get('content-length') || '0');
    if (Number.isFinite(contentLength) && contentLength > MAX_BACKUP_BYTES) {
      throw new ValidationError('Ukuran berkas backup melebihi batas maksimum 15 MB.');
    }
    const rawText = await readTextWithLimit(request, MAX_BACKUP_BYTES);

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new ValidationError('Berkas backup bukan JSON yang valid.');
    }

    const summary = await restoreBackupBundle(db, workspaceId, user.id, parsed);
    return NextResponse.json({ summary });
  } catch (error) {
    return jsonError(error);
  }
}
