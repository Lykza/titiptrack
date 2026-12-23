import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import { SwRegister } from '@/components/pwa/sw-register';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'TitipTrack - Manajemen Titip Jual',
    template: '%s - TitipTrack',
  },
  description: 'Aplikasi manajemen titip jual: Titip, Cek Stok, Tagih, dan Bayar.',
  applicationName: 'TitipTrack',
  icons: {
    icon: [
      { url: '/icons/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/icons/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon.png', sizes: '64x64', type: 'image/png' },
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    shortcut: '/favicon.png',
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'TitipTrack',
  },
};

export const viewport: Viewport = {
  themeColor: '#0D9488',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#EDF6F5] text-[#0F292E] antialiased">
        <SwRegister />
        {children}
      </body>
    </html>
  );
}
