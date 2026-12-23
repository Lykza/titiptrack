# IMPLEMENTATION PLAN — TitipTrack

**Status: DISETUJUI sebagai rencana induk.** Persetujuan ini tidak mengizinkan coding secara otomatis.

## 1. Tujuan

Menjadi pedoman pelaksanaan pengembangan TitipTrack secara bertahap, terukur, dan sesuai spesifikasi. Implementasi harus mengikuti hasil audit repository dan rencana teknis final yang disetujui.

## 2. Dokumen acuan

- `PRD.md`: kebutuhan dan scope produk.
- `USER-FLOW.md`: alur operasional.
- `DATABASE.md`: rancangan data.
- `ARCHITECTURE.md`: rancangan arsitektur.
- `UI-UX.md`: kebutuhan antarmuka.
- `DESIGN.md`: baseline desain yang disetujui.
- `README.md`: status dan aturan proyek.

Jika ditemukan konflik, jangan memilih sendiri. Laporkan konflik dan minta keputusan pengguna.

## 3. Prinsip pelaksanaan

1. Pertahankan scope MVP.
2. Jangan mengubah desain yang telah disetujui.
3. Audit repository sebelum menentukan teknologi atau membuat perubahan.
4. Implementasi bertahap dan dapat diverifikasi.
5. Prioritaskan integritas stok dan keuangan.
6. Tidak ada perubahan file di luar scope tanpa izin tertulis.
7. Jangan melakukan refactoring yang tidak diperlukan.
8. Jangan menghapus histori transaksi final.
9. Setiap fase harus memiliki acceptance criteria dan hasil pengujian.
10. Jika ada ketidakjelasan atau risiko, berhenti dan tanyakan.

## 4. Gate pra-implementasi — wajib

### Gate A: Repository audit
Periksa kondisi aktual:
- Struktur folder dan file.
- Bahasa, framework, runtime, package manager.
- Database, ORM, skema, migrasi.
- Konfigurasi dan environment (jangan menampilkan secret).
- Komponen dan modul yang sudah ada.
- Test, build, lint, dan cara menjalankan proyek.
- File yang berpotensi terdampak.

Jangan mengubah file, memasang dependency, menjalankan migrasi, atau mengubah konfigurasi selama audit.

### Gate B: Specification audit
Bandingkan repository dengan seluruh dokumen. Identifikasi:
- Fitur yang sudah ada.
- Fitur yang belum ada.
- Konflik desain/arsitektur.
- Aturan bisnis yang belum cukup jelas.
- Risiko data dan migrasi.

### Gate C: Rencana teknis final
Susun rencana konkret berdasarkan repository:
- Stack aktual dan rekomendasi (tanpa mengganti stack secara sepihak).
- Struktur modul.
- Skema database dan strategi migrasi.
- Urutan implementasi.
- Daftar file CREATE/MODIFY yang eksplisit.
- Pengujian dan acceptance criteria tiap fase.
- Risiko dan strategi mitigasi.
- Cara menjalankan, backup, dan deployment.

**Setelah Gate C, berhenti dan minta persetujuan eksplisit pengguna. Tidak boleh mulai coding sebelum persetujuan tersebut.**

## 5. Fase implementasi setelah persetujuan rencana teknis

### Phase 1 — Foundation & Application Setup
Fondasi aplikasi, konfigurasi, autentikasi admin, struktur modul, dan database sesuai keputusan teknis.

### Phase 2 — Master Data
Produk, toko mitra, profil usaha, dan versi kesepakatan.

### Phase 3 — Consignment Management
Pencatatan penitipan dan snapshot nilai/aturan transaksi.

### Phase 4 — Inventory Management
Stock ledger, posisi stok, lokasi stok, dan penyesuaian yang dapat diaudit.

### Phase 5 — Stock Reconciliation
Input hitung fisik, retur, rusak, hilang, perhitungan terjual, review, dan finalisasi.

### Phase 6 — Financial Management
Perhitungan komisi, tagihan per rekonsiliasi/gabungan, pembayaran sebagian, dan alokasi pembayaran.

### Phase 7 — Document & WhatsApp
Pembuatan PDF, riwayat dokumen, dan WhatsApp deep link manual.

### Phase 8 — Dashboard & Reporting
Ringkasan operasional, stok, penjualan, komisi, tagihan, pembayaran, dan laporan.

### Phase 9 — Final Testing & Stabilization
Regression test, validasi keamanan, integritas data, backup/restore, dokumentasi penggunaan, dan stabilisasi.

Urutan fase dapat disesuaikan dalam rencana teknis final jika dependensi repository mengharuskannya; perubahan harus dijelaskan dan disetujui.

## 6. Kebijakan scope file

Sebelum setiap fase, AI harus mencantumkan:
- **CREATE:** daftar file baru.
- **MODIFY:** daftar file yang akan diubah.
- **READ:** file yang akan diperiksa.
- **DO NOT TOUCH:** file di luar scope.

Jika ditemukan kebutuhan file tambahan, berhenti dan minta persetujuan sebelum membuat atau mengubahnya.

## 7. Pengujian dan verifikasi

Minimal:
- Unit test rumus rekonsiliasi dan finansial.
- Integration test penitipan, ledger, rekonsiliasi, tagihan, pembayaran, dan alokasi.
- Validasi duplikasi penagihan.
- Validasi batas alokasi pembayaran.
- Pengujian PDF.
- Pengujian alur WhatsApp tanpa mengklaim pesan terkirim.
- Regression test untuk fitur yang telah selesai.
- Build/lint/test sesuai toolchain repository.

Laporkan perintah yang dijalankan dan hasil aktual. Jangan mengklaim test lulus jika tidak dijalankan.

## 8. Change management

Perubahan scope, aturan bisnis, desain, database, atau stack harus:
1. Dijelaskan alasannya.
2. Menyebut dampak file, data, UI, dan test.
3. Menyebut risiko dan alternatif.
4. Menunggu persetujuan eksplisit pengguna sebelum dilakukan.

## 9. Kriteria penyelesaian fase

Setiap fase dinyatakan selesai hanya jika:
- Fitur sesuai acceptance criteria.
- Test terkait dijalankan dan hasil dilaporkan.
- Tidak ada regresi yang diketahui tanpa penjelasan.
- File yang dibuat/diubah dilaporkan.
- Dokumentasi terkait diperbarui hanya dalam scope yang disetujui.

## 10. Instruksi eksekusi saat ini

**TUGAS YANG DIIZINKAN SEKARANG: AUDIT REPOSITORY DAN PERENCANAAN TEKNIS SAJA.**

Dilarang pada tahap ini:
- Menulis atau mengubah kode.
- Membuat file implementasi.
- Menginstal dependency.
- Menjalankan migrasi.
- Mengubah konfigurasi.
- Menghapus atau memindahkan file.

Hasilkan laporan audit dan rencana teknis final, lalu berhenti dan tunggu persetujuan eksplisit pengguna.
