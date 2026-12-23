# DATABASE — TitipTrack

**Status:** Rancangan konseptual; mesin database dan implementasi fisik belum dikunci.

## 1. Prinsip desain data

- Gunakan relasi yang menjaga integritas transaksi.
- Setiap entitas utama menggunakan ID unik (UUID direkomendasikan).
- Nilai uang disimpan sebagai integer dalam satuan mata uang terkecil yang dipilih atau tipe decimal presisi tetap; jangan gunakan floating point.
- Persentase disimpan dengan tipe decimal presisi tetap.
- Kuantitas menggunakan decimal bila produk memungkinkan pecahan; jika tidak, validasi sebagai bilangan bulat.
- Simpan timestamp secara konsisten (UTC direkomendasikan) dan tampilkan menurut zona waktu usaha, default tampilan Asia/Makassar.
- Transaksi final harus dapat ditelusuri dan tidak dihapus secara destruktif.
- Nilai harga, komisi, dan aturan tanggungan harus disnapshot pada transaksi.

## 2. Entitas/tabel konseptual

### `users`
Akun pengguna aplikasi. MVP berfokus pada satu admin/pemilik; struktur dapat mendukung pengembangan peran kemudian tanpa mengharuskan multi-role pada tahap awal.

Kolom konseptual: `id`, `name`, `email/username`, `password_hash`, `status`, `created_at`, `updated_at`.

### `business_profiles`
Identitas usaha penerbit dokumen.

Kolom: `id`, `business_name`, `address`, `phone`, `logo_path`, `document_settings`, timestamps.

### `products`
Master produk.

Kolom: `id`, `name`, `sku` (opsional), `default_selling_price`, `default_commission_percent`, `unit`, `is_active`, timestamps.

### `partners`
Master toko mitra.

Kolom: `id`, `name`, `address`, `whatsapp_number`, `notes`, `is_active`, timestamps.

### `partner_agreements`
Versi kesepakatan per mitra.

Kolom: `id`, `partner_id`, `effective_from`, `effective_until`, `payment_mode`, `return_terms`, `damage_responsibility`, `loss_responsibility`, `damage_charge_value` (opsional), `loss_charge_value` (opsional), `notes`, `status`, timestamps.

### `partner_products`
Ketentuan produk untuk mitra bila berbeda dari nilai default produk.

Kolom: `id`, `partner_id`, `product_id`, `selling_price`, `commission_percent`, `damage_charge_value`, `loss_charge_value`, `effective_from`, `effective_until`, `is_active`.

### `consignments`
Header transaksi penitipan barang.

Kolom: `id`, `partner_id`, `reference_number`, `consignment_date`, `status`, `notes`, `created_by`, timestamps.

### `consignment_items`
Item produk dan kuantitas dalam penitipan.

Kolom: `id`, `consignment_id`, `product_id`, `quantity`, `selling_price_snapshot`, `commission_percent_snapshot`, `agreement_snapshot`, `line_notes`.

### `stock_ledger`
Catatan pergerakan stok yang append-only.

Kolom: `id`, `partner_id`, `product_id`, `source_type`, `source_id`, `location_from`, `location_to`, `quantity`, `occurred_at`, `created_by`, `notes`.

Lokasi konseptual: `PARTNER`, `RETURN_TRANSIT`, `PRODUCER`. Koreksi stok dibuat sebagai entri penyesuaian, bukan mengubah/menghapus pergerakan historis.

### `reconciliations`
Header rekonsiliasi.

Kolom: `id`, `partner_id`, `period_start`, `period_end`, `status`, `finalized_at`, `created_by`, timestamps.

### `reconciliation_items`
Snapshot hasil per produk.

Kolom: `id`, `reconciliation_id`, `product_id`, `available_quantity`, `physical_remaining`, `returned_quantity`, `damaged_quantity`, `lost_quantity`, `sold_quantity`, `selling_price_snapshot`, `commission_percent_snapshot`, `gross_sales`, `commission_amount`, `net_sales`, `damage_responsibility`, `loss_responsibility`, `damage_charge_snapshot`, `loss_charge_snapshot`.

### `return_records`
Detail retur dan penerimaan retur.

Kolom: `id`, `partner_id`, `reconciliation_item_id`, `product_id`, `quantity`, `condition`, `status`, `reported_at`, `received_at`, `received_by`, `notes`.

Status minimal: dilaporkan/transit, diterima produsen, dibatalkan melalui koreksi tercatat.

### `invoices`
Header tagihan.

Kolom: `id`, `partner_id`, `invoice_number`, `billing_mode`, `issue_date`, `due_date`, `subtotal_sales`, `commission_total`, `additional_charges`, `adjustments`, `total_amount`, `status`, timestamps.

`billing_mode` membedakan tagihan per rekonsiliasi dan gabungan.

### `invoice_items`
Item tagihan yang merujuk hasil rekonsiliasi atau tanggungan/penyesuaian.

Kolom: `id`, `invoice_id`, `reconciliation_item_id` (nullable sesuai jenis item), `description`, `quantity`, `unit_value`, `line_amount`, `item_type`.

Satu rekonsiliasi hanya boleh berada pada satu tagihan aktif pada satu waktu. Aturan ini harus dijaga melalui constraint/transaksi database, bukan hanya validasi UI.

### `payments`
Header pembayaran yang diterima.

Kolom: `id`, `partner_id`, `payment_date`, `amount`, `payment_method`, `reference`, `notes`, `created_by`, timestamps.

### `payment_allocations`
Alokasi pembayaran ke tagihan.

Kolom: `id`, `payment_id`, `invoice_id`, `allocated_amount`, timestamps.

Satu pembayaran dapat dialokasikan ke beberapa tagihan dan satu tagihan dapat menerima beberapa pembayaran. Total alokasi tidak boleh melebihi nominal pembayaran atau saldo tagihan. Kebijakan untuk nominal yang belum dialokasikan harus diputuskan sebelum implementasi.

### `documents`
Metadata dokumen yang dihasilkan.

Kolom: `id`, `document_type`, `entity_type`, `entity_id`, `file_path`, `generated_at`, `generated_by`, `version`, `checksum` (opsional).

### `audit_logs`
Jejak aktivitas penting.

Kolom: `id`, `user_id`, `action`, `entity_type`, `entity_id`, `before_data`, `after_data`, `reason`, `created_at`.

## 3. Relasi utama

- `partners` 1—N `partner_agreements`
- `partners` 1—N `consignments`
- `consignments` 1—N `consignment_items`
- `partners` dan `products` direferensikan oleh `stock_ledger`
- `partners` 1—N `reconciliations`
- `reconciliations` 1—N `reconciliation_items`
- `reconciliation_items` dapat direferensikan `return_records` dan `invoice_items`
- `partners` 1—N `invoices`
- `invoices` 1—N `invoice_items`
- `payments` 1—N `payment_allocations`
- `invoices` 1—N `payment_allocations`

## 4. Aturan konsistensi dan transaksi

- Perubahan stok dan dokumen sumber harus terjadi dalam transaksi database yang konsisten.
- `stock_ledger` bersifat append-only.
- Rekonsiliasi final menyimpan snapshot jumlah dan nilai.
- Harga dan komisi historis tidak mengikuti perubahan master setelah transaksi dibuat.
- Retur transit tidak dihitung sebagai stok produsen sampai penerimaan dicatat.
- Tagihan dibuat dari rekonsiliasi final.
- Cegah rekonsiliasi yang sama ditagihkan dua kali pada tagihan aktif.
- Total alokasi pembayaran tidak boleh melampaui pembayaran maupun outstanding tagihan.
- Reversal/adjustment harus menyimpan referensi ke transaksi asal dan alasan.
- Audit log untuk finalisasi, pembalikan, perubahan kesepakatan, tagihan, dan pembayaran.

## 5. Indeks dan validasi

Indeks yang dipertimbangkan: foreign key, nomor tagihan unik, nomor referensi penitipan, pasangan partner/product, tanggal transaksi, status tagihan, serta referensi ledger. Constraint unik dan check constraint ditentukan sesuai database yang dipilih.

## 6. Keputusan yang masih perlu dikonfirmasi saat perencanaan teknis

- Mesin database dan strategi migrasi.
- Apakah kuantitas seluruh produk selalu integer.
- Format nomor dokumen.
- Kebijakan pembayaran yang belum dialokasikan.
- Retensi dokumen dan strategi penyimpanan file.
- Detail multi-user/role bila dibutuhkan setelah MVP.
