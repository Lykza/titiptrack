import { NextResponse } from 'next/server';
import { getReadyDb } from '@/db';

export async function GET() {
  try {
    const db = await getReadyDb();
    await db.$client.execute('SELECT 1');
    return NextResponse.json({ status: 'ok' });
  } catch {
    return NextResponse.json({ status: 'error' }, { status: 503 });
  }
}
