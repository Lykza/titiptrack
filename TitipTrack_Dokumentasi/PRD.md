# PRD — TitipTrack

**Nama produk:** TitipTrack — Pengelola Barang Konsinyasi  
**Status:** Dokumen kebutuhan produk (baseline kerja)

## 1. Ringkasan produk

TitipTrack adalah aplikasi web untuk produsen atau distributor kecil yang menitipkan produk ke toko mitra. Aplikasi membantu mencatat barang yang dititipkan, memeriksa stok fisik, menghitung barang terjual, mengelola retur/kerusakan/kehilangan, menghitung komisi, menerbitkan tagihan, dan mencatat pembayaran.

Masalah utama yang diselesaikan adalah pencatatan konsinyasi yang tersebar atau manual sehingga pemilik usaha kesulitan mengetahui posisi stok, jumlah penjualan, kewajiban toko, dan status pembayaran.

## 2. Tujuan

- Menyediakan catatan konsinyasi yang rapi dan dapat ditelusuri.
- Mengurangi kesalahan hitung saat rekonsiliasi stok.
- Menghitung penjualan, komisi toko, dan nilai tagihan secara konsisten.
- Memisahkan penjualan dari retur, barang rusak, dan barang hilang.
- Menyediakan dokumen ringkasan yang dapat dibagikan kepada toko mitra.
- Menyediakan riwayat pembayaran dan sisa tagihan.

## 3. Pengguna dan peran

### Admin/pemilik
Pengguna utama yang mengelola master data, kesepakatan, penitipan barang, rekonsiliasi, tagihan, pembayaran, dokumen, dan laporan.

### Tim penjualan/pengiriman
Membantu aktivitas pengiriman barang dan pemeriksaan stok fisik. Dalam MVP, aktivitas dicatat/dikelola melalui alur admin; akun dan hak akses terpisah untuk tim belum menjadi kebutuhan yang dikunci.

### Toko mitra
Penerima barang dan pihak yang membayar tagihan. Toko mitra tidak memiliki akun/login pada MVP. Dokumen dikirim atau dibagikan oleh admin.

## 4. Ruang lingkup MVP

### Termasuk
1. Master produk: nama produk, harga jual, dan persentase komisi.
2. Master toko mitra: nama toko dan kontak WhatsApp.
3. Kesepakatan mitra: aturan pembayaran, retur, tanggung jawab barang rusak/hilang, serta nilai tanggungan per unit bila berlaku.
4. Pencatatan barang konsinyasi masuk ke toko.
5. Pencatatan stok fisik dan rekonsiliasi.
6. Perhitungan jumlah terjual, komisi, dan nilai bersih tagihan.
7. Pencatatan retur dan status penerimaan retur oleh produsen.
8. Pencatatan barang rusak dan hilang beserta pihak yang bertanggung jawab.
9. Penagihan per rekonsiliasi atau gabungan beberapa rekonsiliasi.
10. Pencatatan pembayaran penuh/sebagian dan alokasi ke beberapa tagihan.
11. Pembuatan dokumen PDF.
12. Tombol/link WhatsApp dengan template pesan. Integrasi hanya membuka WhatsApp; bukan mengirim otomatis melalui API.
13. Dashboard dan laporan dasar.
14. Koreksi transaksi dengan mekanisme pembalikan/penyesuaian dan audit trail.

### Tidak termasuk
- Login atau portal khusus toko mitra.
- POS untuk toko mitra.
- Barcode scanner.
- Payment gateway.
- Integrasi WhatsApp Business API atau pengiriman pesan otomatis.
- Perpajakan kompleks.
- Aplikasi native Android/iOS.
- Otomatisasi stok melalui perangkat atau sensor.
- Multi-cabang produsen dengan pembukuan terpisah, kecuali diputuskan kemudian.

## 5. Alur bisnis inti

**Titip:** admin mencatat pengiriman barang ke toko; stok toko bertambah.

**Cek stok:** admin memasukkan hasil hitung fisik. Sistem menghitung barang terjual berdasarkan stok tersedia dikurangi sisa fisik, retur, rusak, dan hilang.

**Tagih:** sistem menghitung nilai penjualan, komisi, tanggungan lain sesuai kesepakatan, lalu membuat tagihan.

**Bayar:** pembayaran dicatat dan dialokasikan ke satu atau lebih tagihan. Sisa tagihan dihitung otomatis.

## 6. Aturan bisnis utama

- Pembayaran toko dapat disepakati per rekonsiliasi atau secara gabungan.
- Penagihan dapat dibuat per rekonsiliasi atau menggabungkan beberapa rekonsiliasi.
- Retur bukan penjualan.
- Retur fisik yang belum diterima produsen berada pada lokasi/status transit retur.
- Barang rusak dan hilang dapat menjadi tanggung jawab toko atau produsen sesuai kesepakatan.
- Nilai tanggungan barang rusak/hilang menggunakan nilai per unit yang disepakati, bukan otomatis harga jual eceran.
- Komisi dihitung berdasarkan persentase yang berlaku dan snapshot kesepakatan pada transaksi.
- Transaksi final tidak dihapus untuk memperbaiki kesalahan. Gunakan pembalikan atau penyesuaian yang tercatat.
- Membuka WhatsApp tidak berarti pesan telah terkirim.
- Pembayaran sebagian diperbolehkan.
- Satu pembayaran dapat dialokasikan ke beberapa tagihan; satu tagihan dapat menerima beberapa pembayaran.

## 7. Perhitungan rekonsiliasi

`Terjual = Stok Tersedia - Sisa Fisik - Retur - Rusak - Hilang`

Stok tersedia adalah stok awal periode ditambah barang konsinyasi masuk dan penyesuaian stok sah yang relevan. Sistem harus mencegah hasil negatif atau jumlah yang tidak masuk akal, dan meminta koreksi/penjelasan ketika data tidak konsisten.

Nilai penjualan dihitung dari kuantitas terjual dikalikan harga jual yang berlaku pada saat transaksi. Komisi dihitung menggunakan persentase yang berlaku pada saat transaksi. Nilai tagihan akhir dapat mencakup penjualan bersih, tanggungan kerusakan/kehilangan sesuai perjanjian, serta penyesuaian yang sah.

## 8. Kriteria keberhasilan MVP

- Admin dapat mencatat produk, toko, kesepakatan, dan barang titipan.
- Stok tersedia dan sisa fisik dapat direkonsiliasi dengan perhitungan yang dapat ditelusuri.
- Retur, rusak, dan hilang tercatat terpisah dari penjualan.
- Sistem menghitung komisi dan tagihan berdasarkan snapshot kesepakatan.
- Tagihan dapat dibuat dalam dua pola: per rekonsiliasi dan gabungan.
- Pembayaran sebagian dan alokasi pembayaran tercatat dengan benar.
- PDF menampilkan rincian yang diperlukan dan konsisten dengan data transaksi.
- Riwayat transaksi final dan koreksi dapat diaudit.
- Tidak ada klaim pengiriman WhatsApp otomatis.

## 9. Risiko produk

- Selisih stok akibat pencatatan barang masuk atau hitung fisik yang tidak akurat.
- Perubahan harga/komisi setelah transaksi yang dapat mengubah nilai historis jika tidak menggunakan snapshot.
- Retur yang belum diterima produsen dapat menyebabkan stok ganda bila tidak dipisahkan.
- Alokasi pembayaran lintas tagihan dapat menyebabkan saldo tidak konsisten bila validasi lemah.
- Perbedaan perjanjian antar toko dapat menyebabkan perhitungan tanggungan yang salah.

Mitigasi: ledger stok, snapshot nilai transaksi, status transit retur, validasi alokasi, audit log, dan pengujian kasus bisnis.
