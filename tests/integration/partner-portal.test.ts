import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase, type AppDatabase } from '@/db';
import { runMigrations } from '@/db/migrate';
import { NotFoundError } from '@/lib/errors';
import { createAgreementVersion } from '@/modules/agreements/application/agreement-service';
import { setupFirstAdmin } from '@/modules/auth/application/auth-service';
import { createConsignment } from '@/modules/consignments/application/consignment-service';
import { createInvoice, voidInvoice } from '@/modules/finance/application/invoice-service';
import { getPartnerProductStock } from '@/modules/inventory/application/ledger-service';
import { createPartner, setPartnerActive } from '@/modules/partners/application/partner-service';
import {
  claimPartnerStoreByCode,
  getLinkedPartnerPortalView,
  getPartnerAccountSessionUser,
  listLinkedPartnerStores,
  loginPartnerAccount,
  logoutPartnerAccount,
  registerPartnerAccount,
  submitLinkedPartnerReconciliation,
  submitLinkedPartnerReturn,
  unlinkPartnerStore,
} from '@/modules/partners/application/partner-account-service';
import {
  generatePartnerPortalToken,
  getPartnerPortalView,
  revokePartnerPortalToken,
  submitPartnerPortalReconciliation,
  submitPartnerPortalReturn,
} from '@/modules/partners/application/portal-service';
import { createProduct } from '@/modules/products/application/product-service';
import {
  createReconciliation,
  finalizeReconciliation,
  listReconciliations,
} from '@/modules/reconciliations/application/reconciliation-service';

describe('Partner Portal integration (/mitra/[token])', () => {
  let db: AppDatabase;
  let adminId: string;
  let wsId: string;
  let partnerId: string;
  let otherPartnerId: string;
  let productId: string;

  beforeEach(async () => {
    db = createDatabase(':memory:');
    await runMigrations(db);
    const admin = await setupFirstAdmin(db, {
      name: 'Produsen Portal',
      email: 'portal@titiptrack.local',
      password: 'PasswordKuat123!',
    });
    adminId = admin.user.id;
    wsId = admin.user.workspaceId;

    const p1 = await createPartner(db, wsId, adminId, {
      name: 'Toko Berkah',
      address: 'Jl. Merdeka 10',
      whatsappNumber: '081234567890',
      notes: '',
    });
    partnerId = p1.id;

    const p2 = await createPartner(db, wsId, adminId, {
      name: 'Toko Sejahtera',
      address: 'Jl. Sudirman 20',
      whatsappNumber: '081298765432',
      notes: '',
    });
    otherPartnerId = p2.id;

    const prod = await createProduct(db, wsId, adminId, {
      sku: 'KRP-01',
      name: 'Keripik Pisang',
      unit: 'pcs',
      defaultSellingPrice: 15000,
      defaultCommissionPercent: 15,
      defaultDamageCharge: 12000,
      defaultLossCharge: 12000,
    });
    productId = prod.id;

    await createAgreementVersion(db, wsId, adminId, {
      partnerId,
      effectiveFrom: '2026-01-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Retur layak jual',
      damageResponsibility: 'PARTNER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: 12000,
      lossChargeValue: 12000,
      notes: '',
    });

    await createConsignment(db, wsId, adminId, {
      partnerId,
      consignmentDate: '2026-01-05',
      notes: 'Titipan awal',
      items: [{ productId, quantity: 30, lineNotes: '' }],
      confirmImmediately: true,
    });

    // Titipkan juga ke toko lain untuk verifikasi isolasi data
    await createAgreementVersion(db, wsId, adminId, {
      partnerId: otherPartnerId,
      effectiveFrom: '2026-01-01',
      effectiveUntil: null,
      paymentMode: 'PER_RECONCILIATION',
      returnTerms: 'Retur layak jual',
      damageResponsibility: 'PARTNER',
      lossResponsibility: 'PARTNER',
      damageChargeValue: 12000,
      lossChargeValue: 12000,
      notes: '',
    });
    await createConsignment(db, wsId, adminId, {
      partnerId: otherPartnerId,
      consignmentDate: '2026-01-05',
      notes: 'Titipan toko lain',
      items: [{ productId, quantity: 10, lineNotes: '' }],
      confirmImmediately: true,
    });
  });

  afterEach(() => {
    db.$client.close();
  });

  it('scopes portal view to the token owner and rejects invalid, inactive, or revoked tokens', async () => {
    const { portalToken } = await generatePartnerPortalToken(db, wsId, adminId, partnerId);
    expect(portalToken).toBeTruthy();

    const view = await getPartnerPortalView(db, portalToken);
    expect(view.partner.id).toBe(partnerId);
    expect(view.partner.name).toBe('Toko Berkah');
    expect(view.stockPositions[0]?.partnerQuantity).toBe(30);
    expect(view.recentConsignments).toHaveLength(1);
    expect(view.recentConsignments[0]?.totalQuantity).toBe(30);

    await expect(getPartnerPortalView(db, 'token-tidak-valid')).rejects.toBeInstanceOf(NotFoundError);

    // Nonaktifkan mitra -> portal harus menolak
    await setPartnerActive(db, wsId, adminId, partnerId, false);
    await expect(getPartnerPortalView(db, portalToken)).rejects.toBeInstanceOf(NotFoundError);

    // Aktifkan lagi -> portal kembali bisa diakses
    await setPartnerActive(db, wsId, adminId, partnerId, true);
    const activeView = await getPartnerPortalView(db, portalToken);
    expect(activeView.partner.id).toBe(partnerId);

    // Cabut token -> portal menolak
    await revokePartnerPortalToken(db, wsId, adminId, partnerId);
    await expect(getPartnerPortalView(db, portalToken)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('tracks draft/finalized reconciliations and hides draft/voided invoices from portal view', async () => {
    const { portalToken } = await generatePartnerPortalToken(db, wsId, adminId, partnerId);

    // Draft reconciliation tampil agar mitra bisa memantau status Menunggu Konfirmasi
    const draftRec = await createReconciliation(db, wsId, adminId, {
      partnerId,
      periodStart: '2026-01-01',
      periodEnd: '2026-01-10',
      notes: 'Draft internal',
      items: [
        {
          productId,
          physicalRemaining: 20,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
      finalizeImmediately: false,
    });

    let view = await getPartnerPortalView(db, portalToken);
    expect(view.recentReconciliations).toHaveLength(1);
    expect(view.recentReconciliations[0]?.status).toBe('DRAFT');

    // Finalize -> status di portal ikut berubah menjadi FINAL
    await finalizeReconciliation(db, wsId, adminId, draftRec.reconciliation.id);
    view = await getPartnerPortalView(db, portalToken);
    expect(view.recentReconciliations).toHaveLength(1);
    expect(view.recentReconciliations[0]?.status).toBe('FINAL');

    // Buat invoice lalu void -> invoice void tidak boleh tampil di portal
    const inv = await createInvoice(db, wsId, adminId, {
      partnerId,
      billingMode: 'PER_RECONCILIATION',
      issueDate: '2026-01-11',
      dueDate: '2026-01-18',
      notes: 'Tagihan 1',
      reconciliationIds: [draftRec.reconciliation.id],
      adjustments: [],
      issueImmediately: true,
    });

    view = await getPartnerPortalView(db, portalToken);
    expect(view.recentInvoices).toHaveLength(1);
    expect(view.recentInvoices[0]?.status).toBe('ISSUED');

    await voidInvoice(db, wsId, adminId, inv.invoice.id, { reason: 'Salah input' });
    view = await getPartnerPortalView(db, portalToken);
    expect(view.recentInvoices).toHaveLength(0);
  });

  it('allows partner to submit return transit and draft sales report without mutating stock prematurely', async () => {
    const { portalToken } = await generatePartnerPortalToken(db, wsId, adminId, partnerId);

    // Ajukan retur 5 unit
    const ret = await submitPartnerPortalReturn(db, portalToken, {
      productId,
      quantity: 5,
      condition: 'Kemasan penyok',
      notes: 'Mohon diambil',
    });
    expect(ret.status).toBe('IN_TRANSIT');
    expect(ret.quantity).toBe(5);

    const stockAfterReturn = await getPartnerProductStock(db, wsId, partnerId, productId);
    expect(stockAfterReturn).toBe(25);

    // Lapor stok terjual (sisa fisik 20 dari 25 -> 5 terjual) disimpan sebagai DRAFT
    const rec = await submitPartnerPortalReconciliation(db, portalToken, {
      periodStart: '2026-01-05',
      periodEnd: '2026-01-15',
      notes: 'Laporan minggu 2',
      items: [
        {
          productId,
          physicalRemaining: 20,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
    });
    expect(rec.reconciliation.status).toBe('DRAFT');
    expect(rec.reconciliation.notes).toContain('[Portal Mitra]');

    // Stok mitra tidak berubah sebelum produsen memfinalisasi rekonsiliasi
    const stockAfterDraft = await getPartnerProductStock(db, wsId, partnerId, productId);
    expect(stockAfterDraft).toBe(25);

    const allRecs = await listReconciliations(db, wsId, { partnerId });
    expect(allRecs).toHaveLength(1);
    expect(allRecs[0]?.status).toBe('DRAFT');
  });

  it('supports partner self-registration, login, store code claim across producers, and enforces revocation & isolation', async () => {
    const { portalCode } = await generatePartnerPortalToken(db, wsId, adminId, partnerId);
    expect(portalCode).toMatch(/^[A-Z2-9]{6}$/);

    // Toko mitra daftar akun sendiri
    const reg = await registerPartnerAccount(db, {
      name: 'Owner Toko Berkah',
      email: 'berkah@toko.id',
      password: 'PasswordMitra123!',
      whatsappNumber: '081234567890',
    });
    expect(reg.account.email).toBe('berkah@toko.id');

    const sessionUser = await getPartnerAccountSessionUser(db, reg.rawToken);
    expect(sessionUser?.id).toBe(reg.account.id);

    // Logout & login ulang
    await logoutPartnerAccount(db, reg.rawToken);
    expect(await getPartnerAccountSessionUser(db, reg.rawToken)).toBeNull();

    const loginRes = await loginPartnerAccount(db, {
      email: 'berkah@toko.id',
      password: 'PasswordMitra123!',
    });

    // Klaim kode toko (dengan huruf kecil & spasi untuk uji normalisasi)
    const claimed = await claimPartnerStoreByCode(
      db,
      loginRes.account.id,
      ` ${portalCode.toLowerCase()} `
    );
    expect(claimed.partnerId).toBe(partnerId);

    const stores = await listLinkedPartnerStores(db, loginRes.account.id);
    expect(stores).toHaveLength(1);

    const view = await getLinkedPartnerPortalView(db, loginRes.account.id, partnerId);
    expect(view.stockPositions[0]?.partnerQuantity).toBe(30);

    // Ajukan retur & lapor penjualan lewat akun mitra
    const ret = await submitLinkedPartnerReturn(db, loginRes.account.id, partnerId, {
      productId,
      quantity: 2,
      condition: 'Kemasan sobek',
      notes: '',
    });
    expect(ret.status).toBe('IN_TRANSIT');

    const draft = await submitLinkedPartnerReconciliation(db, loginRes.account.id, partnerId, {
      periodStart: '2026-01-05',
      periodEnd: '2026-01-15',
      notes: 'Dari akun mitra',
      items: [
        {
          productId,
          physicalRemaining: 25,
          returnedQuantity: 0,
          damagedQuantity: 0,
          lostQuantity: 0,
          returnCondition: 'Baik',
          lineNotes: '',
        },
      ],
    });
    expect(draft.reconciliation.status).toBe('DRAFT');

    // Akun mitra lain tidak boleh bisa mengakses toko yang tidak diklaim
    const otherAcc = await registerPartnerAccount(db, {
      name: 'Toko Lain',
      email: 'lain@toko.id',
      password: 'PasswordMitra123!',
      whatsappNumber: '',
    });
    await expect(
      getLinkedPartnerPortalView(db, otherAcc.account.id, partnerId)
    ).rejects.toBeInstanceOf(NotFoundError);

    // Akun mitra dapat memutuskan koneksi toko dengan aman tanpa menghapus data produsen
    await unlinkPartnerStore(db, loginRes.account.id, partnerId);
    expect(await listLinkedPartnerStores(db, loginRes.account.id)).toHaveLength(0);
    await expect(
      getLinkedPartnerPortalView(db, loginRes.account.id, partnerId)
    ).rejects.toBeInstanceOf(NotFoundError);

    // Jika produsen mencabut akses portal, akun mitra tidak bisa mengakses lagi
    await revokePartnerPortalToken(db, wsId, adminId, partnerId);
    await expect(
      getLinkedPartnerPortalView(db, loginRes.account.id, partnerId)
    ).rejects.toBeInstanceOf(NotFoundError);
    await expect(
      claimPartnerStoreByCode(db, otherAcc.account.id, portalCode)
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});
