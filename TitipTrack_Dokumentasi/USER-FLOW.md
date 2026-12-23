# USER FLOW — TitipTrack

**Status:** Rancangan alur operasional MVP

## 1. Alur awal

1. Admin membuka aplikasi dan masuk.
2. Admin melengkapi profil usaha.
3. Admin membuat data produk.
4. Admin membuat data toko mitra.
5. Admin mengatur kesepakatan kerja sama dengan masing-masing toko.
6. Admin mulai mencatat pengiriman barang konsinyasi.

## 2. Master data

### Produk
- Buka menu Produk.
- Tambah atau ubah nama produk.
- Isi harga jual.
- Isi persentase komisi.
- Simpan.
- Produk yang sudah digunakan dalam transaksi historis tidak boleh dihapus secara destruktif; nonaktifkan bila tidak lagi digunakan.

### Toko mitra
- Buka menu Mitra.
- Tambah nama toko dan kontak WhatsApp.
- Lengkapi informasi lain yang diperlukan.
- Simpan.
- Mitra yang memiliki riwayat transaksi dipertahankan; nonaktifkan bila kerja sama berakhir.

### Kesepakatan
- Pilih toko mitra.
- Tentukan pola pembayaran: per rekonsiliasi atau gabungan.
- Tentukan ketentuan retur.
- Tentukan tanggung jawab barang rusak dan hilang.
- Jika ada tanggungan, masukkan nilai per unit yang disepakati.
- Simpan versi kesepakatan. Perubahan kesepakatan berlaku untuk transaksi berikutnya, bukan mengubah transaksi lama.

## 3. Pencatatan barang konsinyasi

1. Admin memilih toko mitra.
2. Admin membuat transaksi penitipan.
3. Admin menambahkan produk dan kuantitas.
4. Sistem mengambil snapshot harga/komisi/kesepakatan yang berlaku.
5. Admin memeriksa ringkasan.
6. Admin mengonfirmasi transaksi.
7. Stok di lokasi toko bertambah melalui stock ledger.

## 4. Pemeriksaan stok dan rekonsiliasi

1. Admin memilih toko dan periode/rekonsiliasi yang akan diperiksa.
2. Sistem menampilkan stok tersedia berdasarkan ledger.
3. Admin memasukkan sisa stok fisik.
4. Admin memasukkan kuantitas retur.
5. Admin memasukkan kuantitas rusak.
6. Admin memasukkan kuantitas hilang.
7. Sistem menghitung jumlah terjual:

   `Terjual = Stok Tersedia - Sisa Fisik - Retur - Rusak - Hilang`

8. Sistem menampilkan ringkasan kuantitas dan nilai.
9. Admin memeriksa hasil dan menyelesaikan rekonsiliasi.
10. Setelah final, rekonsiliasi tidak dihapus atau diedit langsung. Kesalahan diperbaiki melalui pembalikan/penyesuaian.

Validasi: jumlah sisa, retur, rusak, hilang, dan terjual harus masuk akal terhadap stok tersedia. Nilai negatif atau jumlah melebihi stok harus ditolak atau memerlukan proses koreksi yang tercatat.

## 5. Retur

1. Retur dicatat terpisah dari penjualan.
2. Retur yang dilaporkan toko masuk ke status/lokasi transit retur.
3. Admin mencatat penerimaan fisik retur di pihak produsen.
4. Setelah diterima, stok berpindah dari transit retur ke stok produsen.
5. Retur yang belum diterima tidak boleh otomatis menambah stok produsen.

Retur harus memiliki jenis/kondisi dan referensi rekonsiliasi atau transaksi asal bila tersedia.

## 6. Barang rusak dan hilang

1. Admin mencatat jumlah barang rusak atau hilang.
2. Admin memilih pihak yang bertanggung jawab sesuai kesepakatan: toko atau produsen.
3. Jika menjadi tanggungan, sistem menggunakan nilai per unit yang disepakati.
4. Sistem menyimpan snapshot aturan dan nilai yang digunakan.
5. Dampak finansial ditampilkan terpisah dari penjualan normal.

## 7. Penagihan

### Tagihan per rekonsiliasi
1. Admin memilih rekonsiliasi final yang belum ditagihkan.
2. Sistem membuat tagihan dari snapshot rekonsiliasi.
3. Tagihan menampilkan penjualan, komisi, tanggungan, penyesuaian, dan total.
4. Admin memeriksa lalu menerbitkan tagihan.

### Tagihan gabungan
1. Admin memilih beberapa rekonsiliasi final yang belum ditagihkan.
2. Sistem memvalidasi bahwa setiap rekonsiliasi dapat ditagihkan dan belum masuk tagihan aktif lain.
3. Sistem menggabungkan item dan nilai.
4. Admin memeriksa lalu menerbitkan tagihan gabungan.

## 8. Pembayaran

1. Admin membuka tagihan.
2. Admin mencatat tanggal, nominal, metode/referensi, dan catatan pembayaran.
3. Admin mengalokasikan pembayaran ke satu atau lebih tagihan.
4. Sistem memvalidasi alokasi tidak melebihi nilai pembayaran dan saldo tagihan.
5. Sistem memperbarui status: belum dibayar, dibayar sebagian, atau lunas.
6. Pembayaran dapat dilakukan beberapa kali untuk satu tagihan.

Jumlah seluruh alokasi harus sama dengan nominal pembayaran yang dicatat, kecuali sistem secara eksplisit mendukung saldo pembayaran belum dialokasikan melalui keputusan terpisah.

## 9. PDF dan WhatsApp

1. Admin membuka tagihan atau ringkasan rekonsiliasi.
2. Admin menghasilkan PDF.
3. Admin memeriksa dokumen.
4. Admin memilih tombol WhatsApp.
5. Aplikasi membuka WhatsApp dengan nomor dan template pesan.
6. Admin melampirkan PDF atau membagikan tautan/file sesuai kemampuan perangkat.
7. Aplikasi tidak menampilkan status “terkirim” hanya karena WhatsApp terbuka.

## 10. Koreksi, audit, dan backup

- Transaksi final tidak dihapus.
- Koreksi dilakukan melalui reversal/adjustment yang merujuk transaksi asal.
- Catat pengguna, waktu, alasan, dan nilai sebelum/sesudah bila relevan.
- Backup dan restore harus disediakan sesuai strategi penyimpanan yang ditetapkan pada tahap teknis.
- Restore perlu validasi integritas data dan konfirmasi sebelum menimpa data aktif.
