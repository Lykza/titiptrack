import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { auditLogs } from '@/db/schema';
import { UnauthorizedError, ValidationError } from '@/lib/errors';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import {
  changeAdminPassword,
  getSessionUser,
  loginAdmin,
  setupFirstAdmin,
} from '@/modules/auth/application/auth-service';
import { createConsignment } from '@/modules/consignments/application/consignment-service';
import { createInvoice } from '@/modules/finance/application/invoice-service';
import { recordPayment } from '@/modules/finance/application/payment-service';
import { createPartner, getPartnerDetail } from '@/modules/partners/application/partner-service';
import { createProduct } from '@/modules/products/application/product-service';
import { createReconciliation } from '@/modules/reconciliations/application/reconciliation-service';

describe('Phase 10 integration: partner detail history and admin password change', () => {
  let db: AppDatabase;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
  });

  afterEach(() => {
    db.$client.close();
  });

  it('returns live stock, billing summary, and recent transaction history for a partner', async () => {
    const admin = await setupFirstAdmin(db, {
      name: 'Admin Phase 10',
      email: 'admin10@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    const wsId = admin.user.workspaceId;

    const product = await createProduct(db, wsId, admin.user.id, {
      name: 'Dodol Garut',
      sku: 'DG-01',
      defaultSellingPrice: 25_000,
      defaultCommissionPercent: 20, // Net 20,000
      unit: 'box',
    });

    const partner = await createPartner(db, wsId, admin.user.id, {
      name: 'Toko Oleh-Oleh Nusantara',
      whatsappNumber: '081333444555',
      address: 'Jl. Asia Afrika No. 1',
      notes: '',
    });

    await createAgreementVersion(db, wsId, admin.user.id, {
      partnerId: partner.id,
      effectiveFrom: '2026-12-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Retur layak jual',
      damageResponsibility: 'PRODUCER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: null,
      lossChargeValue: 18_000,
      notes: '',
    });

    // Consign 15 units, reconcile: 6 physical remaining, 2 return transit, 1 lost, 6 sold
    const consignment = await createConsignment(db, wsId, admin.user.id, {
      partnerId: partner.id,
      consignmentDate: '2026-12-02',
      notes: 'Kiriman awal',
      items: [{ productId: product.id, quantity: 15, lineNotes: '' }],
      confirmImmediately: true,
    });

    const reconciliation = await createReconciliation(db, wsId, admin.user.id, {
      partnerId: partner.id,
      periodStart: '2026-12-02',
      periodEnd: '2026-12-09',
      notes: 'Rekonsiliasi mingguan',
      items: [
        {
          productId: product.id,
          physicalRemaining: 6,
          returnedQuantity: 2,
          damagedQuantity: 0,
          lostQuantity: 1,
          returnCondition: 'Kemasan utuh',
          lineNotes: '',
        },
      ],
      finalizeImmediately: true,
    });

    // Invoice total: 6 * 20,000 + 18,000 = 138,000; pay 50,000 -> 88,000 outstanding
    const invoice = await createInvoice(db, wsId, admin.user.id, {
      partnerId: partner.id,
      billingMode: 'PER_RECONCILIATION',
      reconciliationIds: [reconciliation.reconciliation.id],
      issueDate: '2026-12-10',
      dueDate: '2026-12-17',
      notes: '',
      adjustments: [],
      issueImmediately: true,
    });

    const payment = await recordPayment(db, wsId, admin.user.id, {
      partnerId: partner.id,
      paymentDate: '2026-12-11',
      amount: 50_000,
      paymentMethod: 'TRANSFER',
      reference: 'BCA-123',
      notes: '',
      allocations: [{ invoiceId: invoice.invoice.id, allocatedAmount: 50_000 }],
    });

    const detail = await getPartnerDetail(db, wsId, partner.id);

    expect(detail.summary).toEqual({
      partnerStockUnits: 6,
      returnTransitUnits: 2,
      openInvoicesCount: 1,
      totalBilledAmount: 138_000,
      totalPaidAmount: 50_000,
      totalOutstandingAmount: 88_000,
    });

    expect(detail.recentConsignments).toHaveLength(1);
    expect(detail.recentConsignments[0]?.id).toBe(consignment.consignment.id);
    expect(detail.recentReconciliations).toHaveLength(1);
    expect(detail.recentReconciliations[0]?.id).toBe(reconciliation.reconciliation.id);
    expect(detail.recentInvoices).toHaveLength(1);
    expect(detail.recentInvoices[0]?.id).toBe(invoice.invoice.id);
    expect(detail.recentInvoices[0]?.outstandingAmount).toBe(88_000);
    expect(detail.recentPayments).toHaveLength(1);
    expect(detail.recentPayments[0]?.id).toBe(payment.id);
    expect(detail.recentPayments[0]?.amount).toBe(50_000);
  });

  it('changes admin password, invalidates other sessions, and logs audit event', async () => {
    const setupResult = await setupFirstAdmin(db, {
      name: 'Admin Keamanan',
      email: 'security@titiptrack.local',
      password: 'OldPassword123!',
    });

    const secondLogin = await loginAdmin(db, {
      email: 'security@titiptrack.local',
      password: 'OldPassword123!',
    });

    // Wrong current password must throw ValidationError
    await expect(
      changeAdminPassword(db, setupResult.user.id, secondLogin.rawToken, {
        currentPassword: 'WrongPassword!',
        newPassword: 'NewPassword456!',
        confirmPassword: 'NewPassword456!',
      })
    ).rejects.toThrow(ValidationError);

    // Valid password change
    await changeAdminPassword(db, setupResult.user.id, secondLogin.rawToken, {
      currentPassword: 'OldPassword123!',
      newPassword: 'NewPassword456!',
      confirmPassword: 'NewPassword456!',
    });

    // Active session remains valid; other session is revoked
    expect((await getSessionUser(db, secondLogin.rawToken))?.id).toBe(setupResult.user.id);
    expect(await getSessionUser(db, setupResult.rawToken)).toBeNull();

    // Old password rejected, new password accepted
    await expect(
      loginAdmin(db, {
        email: 'security@titiptrack.local',
        password: 'OldPassword123!',
      })
    ).rejects.toThrow(UnauthorizedError);

    const newLogin = await loginAdmin(db, {
      email: 'security@titiptrack.local',
      password: 'NewPassword456!',
    });
    expect(newLogin.user.id).toBe(setupResult.user.id);

    // Audit log recorded
    const logs = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'ADMIN_PASSWORD_CHANGED'))
      .all();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.entityId).toBe(setupResult.user.id);
  });
});
