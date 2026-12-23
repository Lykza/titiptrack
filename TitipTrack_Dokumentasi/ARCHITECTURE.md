# ARCHITECTURE — TitipTrack

**Status:** Rancangan konseptual. Stack dan deployment belum dikunci.

## 1. Prinsip arsitektur

Gunakan pendekatan **modular monolith** sebagai rekomendasi awal: satu aplikasi yang dikelola dan dirilis sebagai satu kesatuan, tetapi modul dan tanggung jawab bisnis dipisahkan dengan jelas. Pendekatan ini menjaga kompleksitas MVP tetap terkendali tanpa menutup peluang pemisahan layanan di masa depan.

Pilihan final harus mengikuti audit repository dan persetujuan pengguna.

## 2. Lapisan aplikasi

### Presentation
Antarmuka web, halaman, komponen, validasi input awal, dan penyajian status.

### Application
Use case/alur aplikasi, orkestrasi proses, otorisasi, dan batas transaksi.

### Domain / Business Logic
Aturan konsinyasi, pergerakan stok, rekonsiliasi, komisi, tagihan, pembayaran, dan koreksi. Logika bisnis tidak boleh bergantung pada komponen UI.

### Data Access
Repository/query, transaksi database, migrasi, dan pemetaan data.

### Infrastructure
Autentikasi, penyimpanan file, pembuatan PDF, logging, konfigurasi, backup, dan integrasi eksternal.

## 3. Modul domain

- **Authentication:** autentikasi admin.
- **Business Profile:** identitas usaha dan konfigurasi dokumen.
- **Master Data:** produk dan toko mitra.
- **Agreement:** versi kesepakatan dan ketentuan khusus mitra/produk.
- **Consignment:** transaksi penitipan dan barang keluar.
- **Inventory:** stock ledger dan lokasi stok.
- **Reconciliation:** pemeriksaan stok fisik dan perhitungan penjualan.
- **Returns:** retur dan penerimaan fisik.
- **Finance:** komisi, tagihan, pembayaran, dan alokasi.
- **Documents:** PDF dan metadata dokumen.
- **Reporting:** dashboard dan laporan baca-saja.
- **Audit:** jejak aktivitas dan koreksi.

## 4. Ketergantungan modul

- Consignment menghasilkan pergerakan stok melalui Inventory.
- Reconciliation membaca posisi stok dari Inventory dan menerapkan aturan Domain.
- Returns mengelola perpindahan barang melalui status transit dan penerimaan.
- Finance membuat tagihan dari rekonsiliasi final.
- Payments mengalokasikan pembayaran ke Invoice.
- Documents menghasilkan dokumen berdasarkan snapshot transaksi.
- Reporting membaca data operasional/keuangan tanpa mengubah transaksi.
- Audit menerima catatan aktivitas penting dari modul terkait.

Hindari circular dependency. Modul tidak boleh mengubah tabel/modul lain secara langsung tanpa melalui use case atau layanan domain yang ditentukan.

## 5. API / batas aplikasi konseptual

Nama endpoint dan protokol belum ditetapkan. Kelompok operasi yang diperlukan:

- Auth: login, logout, session.
- Products: list, create, update, deactivate.
- Partners: list, create, update, deactivate.
- Agreements: create version, view history.
- Consignments: create, view, finalize/cancel sesuai aturan.
- Inventory: stock position, ledger, adjustment.
- Reconciliations: draft, calculate, finalize, reverse/adjust.
- Returns: report, receive, view status.
- Invoices: create from reconciliation(s), view, issue.
- Payments: record, allocate, view outstanding.
- Documents: generate/download PDF.
- Reports: dashboard and summaries.

## 6. Data integrity

- Gunakan transaksi database untuk operasi yang mengubah beberapa catatan terkait.
- Ledger stok append-only.
- Snapshot nilai transaksi untuk harga, komisi, dan tanggungan.
- Finalisasi transaksi harus atomik.
- Validasi duplikasi penagihan.
- Validasi batas alokasi pembayaran.
- Gunakan reversal/adjustment, bukan penghapusan riwayat.
- Audit aktivitas finansial dan stok.

## 7. Keamanan

- Password disimpan dalam bentuk hash menggunakan mekanisme aman dari framework.
- Validasi dan otorisasi dilakukan di server, bukan hanya UI.
- Lindungi session dan endpoint.
- Validasi file upload dan akses dokumen.
- Rahasiakan secret melalui environment/configuration management.
- Terapkan backup dan uji pemulihan.
- Catat aktivitas sensitif tanpa menyimpan credential atau secret di log.

## 8. PDF dan WhatsApp

PDF dibuat dari data transaksi yang sudah disimpan/final sehingga isi dokumen konsisten dengan histori. WhatsApp menggunakan deep link dengan nomor dan teks pesan yang telah disiapkan. Pengguna tetap meninjau dan mengirim pesan secara manual. Jangan mengklaim pesan terkirim berdasarkan keberhasilan membuka aplikasi WhatsApp.

## 9. Pengujian

- Unit test untuk rumus stok, komisi, nilai tagihan, dan outstanding.
- Integration test untuk transaksi penitipan, rekonsiliasi, tagihan, dan pembayaran.
- Test constraint untuk duplikasi tagihan dan alokasi.
- Test PDF untuk konsistensi isi.
- Test otorisasi dan validasi server.
- Regression test untuk alur yang sudah stabil.

## 10. Keputusan teknis yang belum dikunci

Framework, bahasa, database, ORM/query layer, metode autentikasi, penyimpanan file, PDF engine, hosting, deployment, observability, dan backup. Tentukan setelah audit repository; jangan mengganti stack yang sudah ada tanpa persetujuan.
