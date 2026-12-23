# UI-UX — TitipTrack

**Status:** Spesifikasi kebutuhan antarmuka. Baseline visual rinci berada di `DESIGN.md`.

## 1. Prinsip pengalaman pengguna

- Utamakan pekerjaan harian: melihat stok, mencatat penitipan, melakukan rekonsiliasi, dan menagih.
- Informasi kuantitas dan uang harus mudah dipindai.
- Kurangi input berulang dengan mengambil data master dan snapshot kesepakatan.
- Berikan ringkasan sebelum transaksi difinalisasi.
- Bedakan status draft, final, dibayar sebagian, lunas, transit retur, dan status penting lainnya.
- Berikan konfirmasi untuk tindakan yang berdampak pada stok atau keuangan.
- Jangan menyembunyikan kesalahan validasi.

## 2. Struktur navigasi

Rekomendasi navigasi utama:
- Dashboard
- Master Data
  - Produk
  - Toko Mitra
  - Kesepakatan
- Operasional
  - Penitipan Barang
  - Stok
  - Rekonsiliasi
  - Retur
- Keuangan
  - Tagihan
  - Pembayaran
- Laporan
- Pengaturan

Desktop menggunakan sidebar dan header. Mobile menggunakan navigasi ringkas/drawer sesuai baseline `DESIGN.md`.

## 3. Kebutuhan halaman

### Dashboard
Tampilkan ringkasan stok di mitra, rekonsiliasi yang perlu ditindaklanjuti, tagihan belum lunas, pembayaran terbaru, dan aktivitas penting. KPI harus berasal dari data yang jelas definisinya.

### Produk
Daftar produk, pencarian, status aktif, harga jual, komisi default, tambah/edit, dan nonaktifkan.

### Toko mitra
Daftar toko, kontak WhatsApp, status kerja sama, ringkasan saldo/tagihan, dan detail riwayat.

### Kesepakatan
Tampilkan mitra, masa berlaku, metode pembayaran, ketentuan retur, tanggung jawab kerusakan/kehilangan, dan nilai tanggungan. Riwayat versi harus dapat dilihat.

### Penitipan barang
Pilih mitra, tanggal, produk, kuantitas, dan catatan. Tampilkan ringkasan sebelum konfirmasi. Setelah dikonfirmasi, tampilkan referensi transaksi.

### Stok
Tampilkan stok per mitra dan produk, pergerakan stok, serta pemisahan lokasi PARTNER, RETURN_TRANSIT, dan PRODUCER bila relevan.

### Rekonsiliasi
Alur bertahap: pilih mitra/periode → lihat stok tersedia → masukkan sisa fisik → masukkan retur/rusak/hilang → lihat hasil hitung → tinjau ringkasan → finalisasi. Jumlah terjual dihitung sistem, bukan input manual biasa.

### Retur
Tampilkan retur yang dilaporkan, jumlah, kondisi, tanggal, status transit, dan tindakan penerimaan oleh produsen.

### Tagihan
Tampilkan nomor tagihan, mitra, tanggal, nilai, pembayaran, outstanding, dan status. Sediakan alur tagihan per rekonsiliasi maupun gabungan.

### Pembayaran
Form catat pembayaran dan alokasi ke tagihan. Tampilkan nominal pembayaran, daftar tagihan, outstanding masing-masing, total alokasi, dan sisa yang belum dialokasikan bila kebijakan tersebut disetujui.

### Laporan
Ringkasan penjualan, komisi, stok, retur, barang rusak/hilang, tagihan, pembayaran, dan outstanding. Filter mitra dan rentang tanggal.

### Pengaturan
Profil usaha, identitas dokumen, preferensi, backup/restore, dan pengaturan aplikasi yang memang termasuk scope.

## 4. Interaksi penting

- Form transaksi menampilkan validasi dekat dengan field terkait.
- Perhitungan otomatis diperbarui ketika input yang relevan berubah.
- Sebelum finalisasi, tampilkan ringkasan lengkap dan minta konfirmasi.
- Transaksi final menampilkan status read-only; koreksi melalui alur adjustment/reversal.
- Tombol WhatsApp membuka aplikasi/website WhatsApp dengan teks yang disiapkan, bukan mengirim otomatis.
- PDF dapat ditinjau atau diunduh sebelum dibagikan.

## 5. Status dan umpan balik

Sediakan state loading, empty, error, success, disabled, dan confirmation. Pesan kesalahan harus menjelaskan tindakan yang dapat dilakukan. Hindari status yang menyesatkan, terutama status pengiriman WhatsApp dan penerimaan retur.

## 6. Tabel dan data finansial

- Gunakan format angka dan mata uang konsisten.
- Bedakan nilai penjualan, komisi, tanggungan, total tagihan, pembayaran, dan sisa tagihan.
- Sediakan pencarian/filter/pagination bila daftar panjang.
- Jangan hanya mengandalkan warna untuk menyampaikan status.
- Pastikan angka penting tetap terbaca pada layar kecil.

## 7. Responsif dan aksesibilitas

- Layout harus dapat digunakan di desktop, tablet, dan ponsel.
- Input memiliki label yang jelas.
- Navigasi keyboard dan focus state harus tersedia.
- Kontras teks dan kontrol diperhatikan.
- Tabel kompleks perlu alternatif tampilan yang layak pada mobile.
- Hormati preferensi reduced motion.

## 8. Batasan desain

Ikuti `DESIGN.md` sebagai baseline visual yang telah disetujui. Dokumen ini menjelaskan kebutuhan dan perilaku UI, bukan izin untuk mengganti warna, tipografi, layout, atau arah visual yang telah disetujui.
