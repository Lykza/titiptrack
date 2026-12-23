import type { NextRequest } from 'next/server';
import { TooManyRequestsError } from '@/lib/errors';

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;
const MAX_TRACKED_KEYS = 2000;

interface AttemptBucket {
  timestamps: number[];
}

const buckets = new Map<string, AttemptBucket>();

function pruneStale(now: number): void {
  const cutoff = now - WINDOW_MS;
  for (const [key, bucket] of buckets.entries()) {
    const active = bucket.timestamps.filter((t) => t > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = active;
    }
  }
}

export function buildLoginRateLimitKey(request: NextRequest, email: string): string {
  const forwarded = request.headers.get('x-forwarded-for');
  const clientIp =
    forwarded?.split(',')[0]?.trim() ||
    request.headers.get('x-real-ip')?.trim() ||
    'local';
  return `${clientIp}:${email.trim().toLowerCase()}`;
}

export function assertLoginAllowed(key: string, now = Date.now()): void {
  const bucket = buckets.get(key);
  if (!bucket) return;

  const cutoff = now - WINDOW_MS;
  const active = bucket.timestamps.filter((t) => t > cutoff);
  if (active.length === 0) {
    buckets.delete(key);
    return;
  }
  bucket.timestamps = active;

  if (active.length >= MAX_FAILED_ATTEMPTS) {
    throw new TooManyRequestsError(
      'Terlalu banyak percobaan masuk yang gagal. Silakan coba lagi setelah 15 menit.'
    );
  }
}

export function recordFailedLoginAttempt(key: string, now = Date.now()): void {
  if (buckets.size >= MAX_TRACKED_KEYS) {
    pruneStale(now);
  }
  const cutoff = now - WINDOW_MS;
  const existing = buckets.get(key);
  const active = existing ? existing.timestamps.filter((t) => t > cutoff) : [];
  active.push(now);
  buckets.set(key, { timestamps: active });
}

export function clearLoginRateLimit(key: string): void {
  buckets.delete(key);
}

export function resetAllLoginRateLimits(): void {
  buckets.clear();
}
