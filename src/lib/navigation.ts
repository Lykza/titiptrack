export type NavIconKey =
  | 'dashboard'
  | 'products'
  | 'partners'
  | 'agreements'
  | 'consignments'
  | 'inventory'
  | 'reconciliations'
  | 'returns'
  | 'invoices'
  | 'payments'
  | 'reports'
  | 'settings';

export interface NavItem {
  label: string;
  href: string;
  icon: NavIconKey;
  enabled: boolean;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export const APP_NAV_GROUPS: NavGroup[] = [
  {
    items: [{ label: 'Dashboard', href: '/', icon: 'dashboard', enabled: true }],
  },
  {
    label: 'Master Data',
    items: [
      { label: 'Produk', href: '/products', icon: 'products', enabled: true },
      { label: 'Toko Mitra', href: '/partners', icon: 'partners', enabled: true },
      { label: 'Kesepakatan', href: '/agreements', icon: 'agreements', enabled: true },
    ],
  },
  {
    label: 'Operasional',
    items: [
      { label: 'Penitipan Barang', href: '/consignments', icon: 'consignments', enabled: true },
      { label: 'Stok', href: '/inventory', icon: 'inventory', enabled: true },
      { label: 'Rekonsiliasi', href: '/reconciliations', icon: 'reconciliations', enabled: true },
      { label: 'Retur', href: '/returns', icon: 'returns', enabled: true },
    ],
  },
  {
    label: 'Keuangan',
    items: [
      { label: 'Tagihan', href: '/invoices', icon: 'invoices', enabled: true },
      { label: 'Pembayaran', href: '/payments', icon: 'payments', enabled: true },
    ],
  },
  {
    label: 'Lainnya',
    items: [
      { label: 'Laporan', href: '/reports', icon: 'reports', enabled: true },
      { label: 'Pengaturan', href: '/settings/business', icon: 'settings', enabled: true },
    ],
  },
];
