import type { Metadata } from 'next';
import Link from 'next/link';
import { WifiOff } from 'lucide-react';

export const metadata: Metadata = { title: 'Offline' };

export default function OfflinePage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-8">
      <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-[#FFFBEB] text-[#D97706]">
          <WifiOff className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="text-base font-semibold text-[#0F172A]">Koneksi Internet Terputus</h1>
        <p className="mt-2 text-sm text-[#475569]">
          TitipTrack memerlukan koneksi internet aktif untuk menjaga akurasi stok dan transaksi
          keuangan di server. Silakan periksa jaringan Anda lalu muat ulang halaman.
        </p>
        <div className="mt-5">
          <Link
            href="/"
            className="inline-flex h-9 items-center justify-center rounded-md bg-[#0D9488] px-4 text-sm font-medium text-white hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] focus-visible:ring-offset-2"
          >
            Coba Muat Ulang
          </Link>
        </div>
      </div>
    </div>
  );
}
