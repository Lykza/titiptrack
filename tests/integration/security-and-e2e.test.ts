import { NextRequest } from 'next/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';

// Simulate unauthenticated HTTP requests (no session cookie)
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => undefined,
  }),
}));

describe('Phase 9 security: server-side auth enforcement across all protected API routes', () => {
  beforeAll(() => {
    process.env.DATABASE_PATH = ':memory:';
  });

  it('rejects unauthenticated requests with HTTP 401 UNAUTHORIZED', async () => {
    const routes: Array<() => Promise<Response>> = [
      async () => {
        const mod = await import('@/app/api/products/route');
        return mod.GET(new NextRequest('http://localhost/api/products'));
      },
      async () => {
        const mod = await import('@/app/api/products/[id]/route');
        return mod.DELETE(new NextRequest('http://localhost/api/products/p1', { method: 'DELETE' }), {
          params: Promise.resolve({ id: 'p1' }),
        });
      },
      async () => {
        const mod = await import('@/app/api/partners/route');
        return mod.GET(new NextRequest('http://localhost/api/partners'));
      },
      async () => {
        const mod = await import('@/app/api/partners/[id]/route');
        return mod.DELETE(new NextRequest('http://localhost/api/partners/m1', { method: 'DELETE' }), {
          params: Promise.resolve({ id: 'm1' }),
        });
      },
      async () => {
        const mod = await import('@/app/api/agreements/route');
        return mod.GET(new NextRequest('http://localhost/api/agreements'));
      },
      async () => {
        const mod = await import('@/app/api/partner-products/route');
        return mod.GET(new NextRequest('http://localhost/api/partner-products'));
      },
      async () => {
        const mod = await import('@/app/api/business-profile/route');
        return mod.GET();
      },
      async () => {
        const mod = await import('@/app/api/consignments/route');
        return mod.POST(
          new NextRequest('http://localhost/api/consignments', {
            method: 'POST',
            body: '{}',
          })
        );
      },
      async () => {
        const mod = await import('@/app/api/consignments/batch/route');
        return mod.POST(
          new NextRequest('http://localhost/api/consignments/batch', {
            method: 'POST',
            body: '{}',
          })
        );
      },
      async () => {
        const mod = await import('@/app/api/consignments/preview-distribution/route');
        return mod.GET(
          new NextRequest('http://localhost/api/consignments/preview-distribution?productId=x')
        );
      },
      async () => {
        const mod = await import('@/app/api/inventory/positions/route');
        return mod.GET(new NextRequest('http://localhost/api/inventory/positions'));
      },
      async () => {
        const mod = await import('@/app/api/inventory/adjustments/route');
        return mod.POST(
          new NextRequest('http://localhost/api/inventory/adjustments', {
            method: 'POST',
            body: '{}',
          })
        );
      },
      async () => {
        const mod = await import('@/app/api/reconciliations/route');
        return mod.GET(new NextRequest('http://localhost/api/reconciliations'));
      },
      async () => {
        const mod = await import('@/app/api/returns/route');
        return mod.GET(new NextRequest('http://localhost/api/returns'));
      },
      async () => {
        const mod = await import('@/app/api/invoices/route');
        return mod.GET(new NextRequest('http://localhost/api/invoices'));
      },
      async () => {
        const mod = await import('@/app/api/payments/route');
        return mod.GET(new NextRequest('http://localhost/api/payments'));
      },
      async () => {
        const mod = await import('@/app/api/documents/route');
        return mod.POST(
          new NextRequest('http://localhost/api/documents', {
            method: 'POST',
            body: '{}',
          })
        );
      },
      async () => {
        const mod = await import('@/app/api/reports/route');
        return mod.GET(new NextRequest('http://localhost/api/reports'));
      },
      async () => {
        const mod = await import('@/app/api/backup/export/route');
        return mod.GET();
      },
      async () => {
        const mod = await import('@/app/api/backup/restore/route');
        return mod.POST(
          new NextRequest('http://localhost/api/backup/restore', {
            method: 'POST',
            body: '{}',
          })
        );
      },
      async () => {
        const mod = await import('@/app/api/auth/change-password/route');
        return mod.POST(
          new NextRequest('http://localhost/api/auth/change-password', {
            method: 'POST',
            body: '{}',
          })
        );
      },
    ];

    for (const callRoute of routes) {
      const response = await callRoute();
      expect(response.status).toBe(401);
      const body = await response.json();
      expect(body.error?.code).toBe('UNAUTHORIZED');
    }
  });
});
