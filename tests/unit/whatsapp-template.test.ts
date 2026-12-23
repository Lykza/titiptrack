import { describe, expect, it } from 'vitest';
import {
  buildInvoiceWhatsappMessage,
  buildWhatsappDeepLink,
} from '@/modules/documents/domain/whatsapp-template';
import { PdfDocumentBuilder, sanitizePdfText } from '@/modules/documents/infrastructure/pdf-writer';

describe('Phase 7 unit: PDF builder and WhatsApp deep link templates', () => {
  it('builds valid WhatsApp deep link and draft message without claiming sent status', () => {
    const msg = buildInvoiceWhatsappMessage({
      businessName: 'Dapur Nusantara',
      detail: {
        invoice: {
          id: 'inv-1',
          workspaceId: 'default-workspace',
          partnerId: 'p-1',
          invoiceNumber: 'INV-202612-0001',
          billingMode: 'PER_RECONCILIATION',
          issueDate: '2026-12-16',
          dueDate: '2026-12-23',
          subtotalSales: 140_000,
          commissionTotal: 21_000,
          additionalCharges: 14_000,
          adjustments: 0,
          totalAmount: 133_000,
          status: 'PARTIALLY_PAID',
          notes: '',
          voidReason: null,
          issuedAt: '2026-12-16T00:00:00.000Z',
          voidedAt: null,
          createdBy: 'u-1',
          createdAt: '2026-12-16T00:00:00.000Z',
          updatedAt: '2026-12-16T00:00:00.000Z',
        },
        partner: {
          id: 'p-1',
          name: 'Toko Sinar',
          address: 'Jl. Mawar 1',
          whatsappNumber: '6281234567890',
        },
        items: [],
        linkedReconciliations: [
          {
            id: 'rec-1',
            referenceNumber: 'REK-202612-0001',
            periodStart: '2026-12-01',
            periodEnd: '2026-12-15',
          },
        ],
        allocations: [],
        paidAmount: 50_000,
        outstandingAmount: 83_000,
      },
    });

    expect(msg).toContain('Dapur Nusantara');
    expect(msg).toContain('INV-202612-0001');
    expect(msg).toContain('REK-202612-0001');
    expect(msg).toContain('133.000');
    expect(msg).toContain('83.000');
    expect(msg.toLowerCase()).not.toContain('telah terkirim');

    const link = buildWhatsappDeepLink('6281234567890', msg);
    expect(link.startsWith('https://wa.me/6281234567890?text=')).toBe(true);
    expect(decodeURIComponent(link.split('?text=')[1])).toBe(msg);
  });

  it('produces valid PDF 1.4 structure and sanitizes non-breaking spaces', () => {
    expect(sanitizePdfText('Rp\u00A015.000 – Lunas')).toBe('Rp 15.000 - Lunas');

    const pdf = new PdfDocumentBuilder();
    pdf.drawText(40, 780, 'TEST INVOICE', { size: 14, bold: true });
    pdf.drawRightText(555, 780, 'Rp\u00A0150.000', { size: 12 });
    const buf = pdf.build('TitipTrack Test');
    const raw = buf.toString('latin1');

    expect(raw.startsWith('%PDF-1.4\n')).toBe(true);
    expect(raw).toContain('xref\n');
    expect(raw).toContain('%%EOF\n');
    expect(raw).toContain('TEST INVOICE');
    expect(raw).toContain('Rp 150.000');
  });
});
