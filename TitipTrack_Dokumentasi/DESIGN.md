# DESIGN — TitipTrack

**Status: DISETUJUI sebagai baseline desain.** Perubahan arah visual atau aturan di dokumen ini memerlukan persetujuan eksplisit pengguna.

## 1. Arah desain

**Modern Business Utility Dashboard**: profesional, bersih, fungsional, konsisten, dan efisien. Antarmuka harus terasa seperti perangkat kerja bisnis, bukan landing page promosi.

Prioritas: keterbacaan data, kejelasan status, kecepatan input, dan pencegahan kesalahan transaksi.

## 2. Palet warna baseline

| Token | Warna | Penggunaan |
|---|---|---|
| Primary | `#2563EB` | Aksi utama dan elemen interaktif |
| Primary hover | `#1D4ED8` | Hover aksi utama |
| Primary light | `#EFF6FF` | Latar penekanan ringan |
| Background | `#F8FAFC` | Latar aplikasi |
| Surface | `#FFFFFF` | Panel dan permukaan |
| Border | `#E2E8F0` | Garis pemisah |
| Text primary | `#0F172A` | Teks utama |
| Text secondary | `#475569` | Teks pendukung |
| Muted | `#94A3B8` | Metadata/teks redup |
| Success | `#16A34A` | Status berhasil |
| Warning | `#D97706` | Status peringatan |
| Danger | `#DC2626` | Error/tindakan berisiko |
| Info | `#0284C7` | Informasi |

Warna status tidak boleh menjadi satu-satunya pembeda; sertakan label atau ikon yang sesuai.

## 3. Tipografi

Rekomendasi font: **Inter** atau fallback sans-serif yang setara. Gunakan hierarki konsisten untuk judul halaman, heading bagian, body, label, metadata, dan angka KPI. Angka finansial harus mudah dipindai dan sejajar bila ditampilkan dalam kolom.

## 4. Spacing dan layout

- Gunakan skala spacing berbasis kelipatan 4px.
- Hindari padding berlebihan dan kartu yang tidak memberi nilai informasi.
- Desktop: sidebar, header, dan area konten utama yang fleksibel.
- Mobile: navigasi drawer atau pola ringkas yang tetap mudah dijangkau.
- Gunakan grid dan alignment konsisten.

## 5. Komponen

### Button
Bedakan primary, secondary, tertiary/ghost, dan destructive. Tampilkan state hover, focus, active, disabled, dan loading.

### Form control
Label jelas, helper text bila perlu, validasi dekat field, dan state error yang terbaca.

### Table
Header jelas, kolom angka rata kanan, status mudah dipindai, dan perilaku responsive yang ditentukan untuk layar kecil.

### Card/panel
Gunakan hanya untuk mengelompokkan informasi yang memang berkaitan. Hindari membuat setiap elemen menjadi kartu.

### Badge/status
Gunakan warna semantik secara konsisten dengan label teks.

### Dialog
Gunakan untuk konfirmasi atau tugas singkat. Jelaskan konsekuensi untuk tindakan final/finansial.

### Icon
Gunakan ikon outline konsisten (Lucide atau setara). Jangan gunakan emoji sebagai ikon UI.

## 6. Status interaksi

Setiap komponen interaktif perlu state default, hover, focus, active, disabled, loading, success, dan error sesuai relevansi. Focus harus terlihat jelas. Hindari animasi yang menghambat pekerjaan.

## 7. Responsive

Pastikan layout dan alur penting dapat digunakan pada desktop, tablet, dan mobile. Tabel lebar harus memiliki strategi mobile yang disengaja, bukan sekadar mengecilkan seluruh kolom.

## 8. Aksesibilitas

Targetkan praktik WCAG 2.2 AA sejauh relevan:
- Kontras teks dan kontrol memadai.
- Label input terhubung dengan field.
- Navigasi keyboard.
- Focus state terlihat.
- Status tidak disampaikan melalui warna saja.
- Hormati `prefers-reduced-motion`.

## 9. Panduan UI khusus domain

- Rekonsiliasi harus menonjolkan stok tersedia, sisa fisik, retur, rusak, hilang, dan terjual.
- Nilai penjualan, komisi, tanggungan, total tagihan, pembayaran, dan outstanding harus dibedakan.
- Status retur transit harus berbeda dari retur yang telah diterima produsen.
- Finalisasi dan pembalikan transaksi memerlukan konfirmasi dan jejak audit.

## 10. Batasan untuk AI implementer

- Jangan mengganti palet, tipografi, layout utama, atau arah visual tanpa persetujuan.
- Jangan menambahkan gradient, glassmorphism, dekorasi, atau pola kartu secara berlebihan.
- Jangan menggunakan emoji sebagai ikon UI.
- Jangan mengubah business logic hanya demi menyesuaikan tampilan.
- Jangan melakukan refactoring di luar scope.
- Bila implementasi aktual bertentangan dengan baseline ini, laporkan konflik dan minta keputusan sebelum mengubahnya.
