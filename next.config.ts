import type { NextConfig } from 'next';

const isCloudflareBuild = process.env.CF_BUILD === '1';

const nextConfig: NextConfig = {
  // Keep @libsql/client external on local Node.js so native SQLite bindings resolve cleanly;
  // during Cloudflare OpenNext builds (CF_BUILD=1), bundle its "workerd" web export instead.
  serverExternalPackages: isCloudflareBuild ? [] : ['@libsql/client'],
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
      {
        source: '/api/(.*)',
        headers: [
          // Prevent Cloudflare Proxy/CDN from caching authenticated JSON/session responses
          { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        ],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
