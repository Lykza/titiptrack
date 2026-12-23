# TitipTrack — Pengelola Barang Konsinyasi

TitipTrack adalah aplikasi web untuk produsen/distributor kecil dalam mengelola alur konsinyasi **Titip → Cek Stok → Tagih → Bayar**, termasuk pencatatan stok per lokasi (`PARTNER`, `RETURN_TRANSIT`, `PRODUCER`), snapshot harga/komisi/kesepakatan, rekonsiliasi stok fisik, manajemen retur, tagihan per rekonsiliasi maupun gabungan, pembayaran sebagian beserta alokasi, pembuatan PDF, tautan WhatsApp manual, laporan, serta backup & restore.

## Menjalankan Aplikasi

1. **Siapkan environment**
   Salin `.env.example` menjadi `.env` bila ingin menyesuaikan konfigurasi:
   - `DATABASE_PATH=./storage/titiptrack.db`
   - `STORAGE_DIR=./storage`
   - `COOKIE_SECURE=false` (ubah ke `true` di balik HTTPS)
   - `APP_TIMEZONE=Asia/Makassar`

2. **Pasang dependensi dan jalankan migrasi database**
   ```bash
   npm install
   npm run db:migrate
   ```

3. **Jalankan mode pengembangan atau produksi**
   ```bash
   # Mode development
   npm run dev

   # Mode production
   npm run build
   npm start
   ```

4. **Setup awal**
   - Kunjungi `/setup` saat pertama kali menjalankan aplikasi untuk membuat akun admin pertama.
   - Masuk melalui `/login`.

## Alur Penggunaan Operasional

1. **Pengaturan Profil Usaha (`/settings/business`)**: Lengkapi nama usaha, alamat, kontak, zona waktu, catatan footer tagihan, dan logo usaha.
2. **Master Data (`/products`, `/partners`, `/agreements`)**:
   - Tambahkan produk (harga jual default, komisi default, satuan).
   - Tambahkan toko mitra dan nomor WhatsApp.
   - Buat versi kesepakatan aktif per mitra (mode pembayaran, ketentuan retur, tanggung jawab & tarif barang rusak/hilang) serta ketentuan khusus produk per mitra bila ada.
3. **Penitipan Barang (`/consignments`)**: Catat transaksi penitipan (Draft atau Konfirmasi langsung). Konfirmasi menerbitkan nomor `TTP-YYYYMM-XXXX`, mengunci snapshot harga/komisi/kesepakatan, dan menambah stok lokasi `PARTNER` via stock ledger.
4. **Stok & Ledger (`/inventory`)**: Pantau posisi stok terpisah antara `PARTNER`, `RETURN_TRANSIT`, dan `PRODUCER`, telusuri riwayat ledger append-only, dan catat penyesuaian stok teraudit bila diperlukan.
5. **Rekonsiliasi & Retur (`/reconciliations`, `/returns`)**:
   - Masukkan sisa fisik, retur, rusak, dan hilang; sistem menghitung `Terjual = Stok Tersedia - Sisa Fisik - Retur - Rusak - Hilang`.
   - Finalisasi menerbitkan `REK-YYYYMM-XXXX`, mengurangi stok terjual/rusak/hilang, dan memindahkan barang retur ke status `Transit Retur`.
   - Konfirmasi penerimaan fisik retur di `/returns` memindahkan barang dari `RETURN_TRANSIT` ke `PRODUCER`.
6. **Tagihan & Pembayaran (`/invoices`, `/payments`)**:
   - Terbitkan tagihan (`INV-YYYYMM-XXXX`) per rekonsiliasi atau gabungan (dicegah dari penagihan ganda melalui constraint database).
   - Catat pembayaran (`PAY-YYYYMM-XXXX`) penuh atau sebagian dan alokasikan ke satu atau lebih tagihan mitra.
7. **Dokumen PDF & WhatsApp**:
   - Pada detail tagihan atau rekonsiliasi final, buat PDF berversi (`INVOICE_PDF` / `RECONCILIATION_PDF`) untuk pratinjau atau unduhan.
   - Gunakan tombol WhatsApp untuk membuka draf pesan via deep link `https://wa.me/...`; lampirkan PDF dan kirim secara manual dari WhatsApp.
8. **Laporan & Backup (`/reports`, `/settings/business`)**:
   - Filter ringkasan penjualan, komisi, retur, rusak/hilang, tagihan, pembayaran, dan outstanding berdasarkan mitra serta rentang tanggal.
   - Unduh backup JSON (dilengkapi checksum SHA-256) dan lakukan restore dengan validasi integritas di `/settings/business`. Cadangkan pula folder `storage/` untuk menyimpan berkas PDF dan logo.

## Skrip Pengujian & Verifikasi

```bash
npm test       # Menjalankan seluruh unit & integration test (Vitest)
npm run typecheck
npm run lint
npm run build
```
