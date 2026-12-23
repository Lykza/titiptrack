import { UnauthorizedError, ValidationError } from '@/lib/errors';

const GOOGLE_SECURETOKEN_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  name: string;
}

export interface JwksFetchResult {
  keys: JsonWebKey[];
  maxAgeSeconds: number;
}

export type JwksFetcher = () => Promise<JwksFetchResult>;

interface CachedJwks {
  keys: Map<string, JsonWebKey>;
  fetchedAtMs: number;
  expiresAtMs: number;
}

let cachedJwks: CachedJwks | null = null;

export function clearFirebaseJwksCache(): void {
  cachedJwks = null;
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLength);
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

function decodeJwtJsonPart<T>(part: string): T {
  try {
    const bytes = base64UrlToUint8Array(part);
    return JSON.parse(Buffer.from(bytes).toString('utf8')) as T;
  } catch {
    throw new UnauthorizedError('Format token Google tidak valid.');
  }
}

async function defaultJwksFetcher(): Promise<JwksFetchResult> {
  const res = await fetch(GOOGLE_SECURETOKEN_JWKS_URL);
  if (!res.ok) {
    throw new UnauthorizedError('Gagal mengambil kunci publik verifikasi Google.');
  }
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSeconds = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) : 3600;
  const body = (await res.json()) as { keys?: JsonWebKey[] };
  if (!Array.isArray(body.keys) || body.keys.length === 0) {
    throw new UnauthorizedError('Respons kunci publik Google tidak valid.');
  }
  return { keys: body.keys, maxAgeSeconds };
}

async function getJwkByKid(
  kid: string,
  nowMs: number,
  fetcher: JwksFetcher
): Promise<JsonWebKey | null> {
  if (cachedJwks && nowMs < cachedJwks.expiresAtMs) {
    const hit = cachedJwks.keys.get(kid);
    if (hit) return hit;
    // Avoid hammering JWKS endpoint if already refreshed within the last 60s
    if (nowMs - cachedJwks.fetchedAtMs < 60_000) {
      return null;
    }
  }

  const { keys, maxAgeSeconds } = await fetcher();
  const keyMap = new Map<string, JsonWebKey>();
  for (const jwk of keys) {
    const jwkWithKid = jwk as JsonWebKey & { kid?: string };
    if (jwkWithKid.kid && jwk.kty === 'RSA') {
      keyMap.set(jwkWithKid.kid, jwk);
    }
  }

  cachedJwks = {
    keys: keyMap,
    fetchedAtMs: nowMs,
    expiresAtMs: nowMs + maxAgeSeconds * 1000,
  };

  return keyMap.get(kid) ?? null;
}

export interface VerifyFirebaseTokenOptions {
  projectId: string;
  nowMs?: number;
  jwksFetcher?: JwksFetcher;
}

/**
 * Verifies a Firebase Authentication ID token (RS256 JWT) using standard Web Crypto
 * (`crypto.subtle`) so it works identically on Cloudflare Workers and Node.js.
 */
export async function verifyFirebaseIdToken(
  idToken: string,
  options: VerifyFirebaseTokenOptions
): Promise<VerifiedFirebaseUser> {
  const { projectId, nowMs = Date.now(), jwksFetcher = defaultJwksFetcher } = options;
  if (!projectId || !projectId.trim()) {
    throw new ValidationError('Konfigurasi FIREBASE_PROJECT_ID belum diatur di server.');
  }
  if (!idToken || typeof idToken !== 'string') {
    throw new ValidationError('Token Google wajib disertakan.');
  }

  const parts = idToken.trim().split('.');
  if (parts.length !== 3 || !parts[0] || !parts[1] || !parts[2]) {
    throw new UnauthorizedError('Format token Google tidak valid.');
  }

  const header = decodeJwtJsonPart<{ alg?: unknown; kid?: unknown }>(parts[0]);
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || header.kid.length === 0) {
    throw new UnauthorizedError('Header algoritma token Google tidak valid.');
  }

  const payload = decodeJwtJsonPart<{
    iss?: unknown;
    aud?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    email?: unknown;
    email_verified?: unknown;
    name?: unknown;
  }>(parts[1]);

  const nowSec = Math.floor(nowMs / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.iss !== expectedIssuer || payload.aud !== projectId) {
    throw new UnauthorizedError('Token Google bukan berasal dari proyek Firebase aplikasi ini.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0 || payload.sub.length > 128) {
    throw new UnauthorizedError('Subjek pengguna pada token Google tidak valid.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new UnauthorizedError('Sesi token Google telah kedaluwarsa. Silakan coba masuk lagi.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new UnauthorizedError('Waktu penerbitan token Google tidak valid.');
  }
  if (typeof payload.email !== 'string' || payload.email.trim().length === 0) {
    throw new UnauthorizedError('Akun Google tidak memiliki alamat email yang valid.');
  }
  if (payload.email_verified !== true) {
    throw new UnauthorizedError('Alamat email Google harus sudah terverifikasi.');
  }

  const jwk = await getJwkByKid(header.kid, nowMs, jwksFetcher);
  if (!jwk) {
    throw new UnauthorizedError('Kunci penandatangan token Google tidak dikenali.');
  }

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const signature = base64UrlToUint8Array(parts[2]);

  const validSignature = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    signature as BufferSource,
    signingInput
  );

  if (!validSignature) {
    throw new UnauthorizedError('Tanda tangan kriptografi token Google tidak valid.');
  }

  const email = payload.email.trim().toLowerCase();
  const displayName =
    typeof payload.name === 'string' && payload.name.trim().length >= 2
      ? payload.name.trim().slice(0, 100)
      : email.split('@')[0].slice(0, 100) || 'Admin';

  return {
    uid: payload.sub,
    email,
    name: displayName,
  };
}
