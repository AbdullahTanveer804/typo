import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getStorage, getStorageMode } from '@/lib/storage';

function verifyCronSecret(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided, 'utf8').digest();
  const b = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const expectedSecret = process.env.CRON_SECRET?.trim();
  if (expectedSecret) {
    const authHeader = request.headers.get('authorization') ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token || !verifyCronSecret(token, expectedSecret)) {
      return NextResponse.json(
        { ok: false, error: 'Unauthorized' },
        { status: 401, headers: { 'Cache-Control': 'no-store' } },
      );
    }
  }

  try {
    const storage = getStorage();
    await storage.ping();
    return NextResponse.json(
      {
        ok: true,
        mode: getStorageMode(),
        timestamp: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    console.error('GET /api/cron/keepalive failed:', error);
    return NextResponse.json(
      { ok: false, error: 'Keepalive check failed.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
