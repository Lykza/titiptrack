# TitipTrack

**TitipTrack — Pengelola Barang Konsinyasi**

TitipTrack adalah aplikasi web untuk membantu produsen atau distributor kecil mengelola barang yang dititipkan kepada toko mitra. Aplikasi berfokus pada pencatatan alur **Titip → Cek Stok → Tagih**, perhitungan penjualan dan komisi, pengelolaan retur, serta pembuatan dokumen tagihan.

## Status proyek

- Dokumentasi produk dan rancangan awal telah disusun.
- `DESIGN.md` telah disetujui sebagai baseline desain.
- `IMPLEMENTATION-PLAN.md` telah disetujui sebagai rencana induk proses implementasi.
- Audit repository dan penyusunan rencana teknis final harus dilakukan sebelum coding.
- **Coding belum diizinkan** sampai hasil audit dan rencana teknis final disampaikan dan mendapat persetujuan eksplisit pengguna.
- Stack teknologi, framework, mesin database, dan hosting belum dikunci.

## Daftar dokumentasi

| Dokumen | Fungsi |
|---|---|
| `PRD.md` | Tujuan produk, pengguna, ruang lingkup, fitur MVP, dan kriteria keberhasilan |
| `USER-FLOW.md` | Alur penggunaan dari pengaturan data sampai penagihan dan pembayaran |
| `DATABASE.md` | Model data, entitas, relasi, dan aturan konsistensi data |
| `ARCHITECTURE.md` | Rancangan arsitektur aplikasi dan batas tanggung jawab modul |
| `UI-UX.md` | Struktur halaman, kebutuhan interaksi, dan perilaku antarmuka |
| `DESIGN.md` | Baseline visual, komponen, aksesibilitas, dan batasan desain |
| `IMPLEMENTATION-PLAN.md` | Tahapan implementasi, approval gate, dan aturan kerja AI |
| `README.md` | Pintu masuk proyek dan petunjuk membaca dokumentasi |

## Urutan membaca

1. Baca `README.md` untuk memahami status dan aturan proyek.
2. Baca `PRD.md` untuk memahami tujuan dan batasan produk.
3. Baca `USER-FLOW.md` dan `DATABASE.md` untuk memahami proses bisnis dan data.
4. Baca `ARCHITECTURE.md` untuk memahami rancangan teknis konseptual.
5. Baca `UI-UX.md` dan `DESIGN.md` untuk memahami kebutuhan antarmuka dan baseline visual.
6. Baca `IMPLEMENTATION-PLAN.md` untuk mengikuti tahapan kerja dan approval gate.

## Ringkasan ruang lingkup MVP

- Satu akun admin/pemilik sebagai pengguna utama.
- Pengelolaan produk dan toko mitra.
- Pengaturan kesepakatan konsinyasi.
- Pencatatan barang keluar untuk dititipkan.
- Pencatatan stok fisik dan rekonsiliasi.
- Pencatatan retur, barang rusak, dan barang hilang.
- Pembuatan tagihan per rekonsiliasi atau gabungan beberapa rekonsiliasi.
- Pencatatan pembayaran, termasuk pembayaran sebagian dan alokasi pembayaran.
- Pembuatan PDF dan pembukaan WhatsApp melalui deep link.

Toko mitra tidak memiliki akun atau akses login pada MVP.

## Aturan wajib untuk Antigravity / AI Agent

1. Baca seluruh dokumen sebelum mengusulkan atau melakukan perubahan.
2. Perlakukan dokumen sebagai spesifikasi kerja; jangan mengarang kebutuhan yang tidak tertulis.
3. `DESIGN.md` adalah baseline desain yang telah disetujui. Jangan mengubah arah visual, warna, tipografi, atau pola komponen tanpa izin eksplisit.
4. `IMPLEMENTATION-PLAN.md` adalah rencana induk yang telah disetujui, tetapi bukan izin langsung untuk coding.
5. Lakukan audit repository terlebih dahulu. Identifikasi teknologi dan kondisi aktual dari file yang benar-benar ada; jangan menebak.
6. Setelah audit, susun rencana teknis final yang menyebutkan keputusan teknologi, urutan kerja, file yang akan dibuat/diubah, migrasi, pengujian, dan risiko.
7. **Berhenti dan minta persetujuan eksplisit atas rencana teknis final sebelum coding.**
8. Jangan membuat, mengubah, memindahkan, atau menghapus file di luar scope yang telah disetujui.
9. Jangan melakukan refactoring, menambah fitur, mengganti stack, memasang dependency, menjalankan migrasi, atau mengubah konfigurasi tanpa otorisasi yang sesuai.
10. Jika menemukan konflik spesifikasi, risiko data, atau keputusan yang belum jelas, berhenti dan ajukan pertanyaan. Jangan mengambil keputusan bisnis sendiri.
11. Pertahankan riwayat transaksi. Jangan menghapus transaksi final untuk memperbaiki kesalahan; gunakan pembalikan atau penyesuaian yang dapat diaudit.
12. Laporkan file yang dibaca, dibuat, diubah, pengujian yang dijalankan, hasilnya, dan hal yang belum selesai.

## Keputusan teknis yang belum dikunci

Framework, bahasa implementasi, mesin database, strategi autentikasi, penyimpanan dokumen, hosting, deployment, dan strategi backup harus ditentukan berdasarkan audit repository serta disetujui sebelum implementasi.

## Catatan status dokumen

Persetujuan eksplisit yang tercatat:
- `DESIGN.md`: disetujui sebagai baseline.
- `IMPLEMENTATION-PLAN.md`: disetujui sebagai rencana induk dengan approval gate.

Dokumen lainnya merupakan spesifikasi kerja/rancangan yang dihimpun untuk paket ini. Jika ada perbedaan dengan keputusan terbaru pengguna, keputusan terbaru pengguna yang berlaku dan perubahan harus dicatat.
