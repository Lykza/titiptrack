import { describe, expect, it } from 'vitest';
import { formatAuditAction, formatAuditEntityType } from '@/modules/audit/domain/format-audit';

describe('audit log Indonesian formatter', () => {
  it('translates audit action codes and entity types into Indonesian labels', () => {
    expect(formatAuditAction('ADMIN_LOGIN')).toBe('Admin masuk ke sistem');
    expect(formatAuditAction('CONSIGNMENT_CREATED_CONFIRMED')).toBe(
      'Penitipan barang dibuat & dikonfirmasi'
    );
    expect(formatAuditAction('PAYMENT_RECORDED')).toBe('Pembayaran mitra dicatat');
    expect(formatAuditAction('CUSTOM_UNKNOWN_ACTION')).toBe('custom unknown action');

    expect(formatAuditEntityType('consignments')).toBe('Penitipan');
    expect(formatAuditEntityType('partner_agreements')).toBe('Kesepakatan Mitra');
    expect(formatAuditEntityType('unknown_table')).toBe('unknown table');
  });
});
