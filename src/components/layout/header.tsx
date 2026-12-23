'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown, Loader2, LogOut, Menu, Settings, User } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface HeaderProps {
  userName: string;
  userEmail: string;
  onOpenMobileMenu: () => void;
}

export function Header({
  userName,
  userEmail,
  onOpenMobileMenu,
}: HeaderProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);
  const [logoutError, setLogoutError] = React.useState<string | null>(null);
  const menuContainerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!menuOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  async function handleLogout() {
    setLoggingOut(true);
    setLogoutError(null);
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setLogoutError(data?.error?.message || 'Gagal keluar. Silakan coba lagi.');
        return;
      }
      setMenuOpen(false);
      router.push('/login');
      router.refresh();
    } catch {
      setLogoutError('Koneksi gagal saat keluar. Silakan coba lagi.');
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-[#D7E8E5] bg-white/90 px-4 backdrop-blur-sm lg:px-6">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={onOpenMobileMenu}
          aria-label="Buka menu navigasi"
          className="lg:hidden"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </Button>
        <span className="text-sm font-medium text-[#475569] lg:hidden">TitipTrack</span>
      </div>

      <div ref={menuContainerRef} className="relative">
        <button
          type="button"
          onClick={() => {
            setLogoutError(null);
            setMenuOpen((prev) => !prev);
          }}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label="Menu profil pengguna"
          className="flex items-center gap-2.5 rounded-xl border border-transparent px-2 py-1.5 text-left transition-colors duration-150 hover:border-[#D7E8E5] hover:bg-[#F2FAF9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
        >
          <div className="hidden text-right leading-tight sm:block">
            <p className="text-xs font-semibold text-[#0F292E]">{userName}</p>
            <p className="text-[11px] text-[#4E6B6E]">{userEmail}</p>
          </div>
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#CCFBF1] text-[#0F766E]">
            <User className="h-4 w-4" aria-hidden="true" />
          </div>
          <ChevronDown
            className={`h-3.5 w-3.5 text-[#475569] transition-transform duration-150 ${
              menuOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {menuOpen && (
          <div
            role="menu"
            aria-label="Menu akun pengguna"
            className="absolute right-0 z-50 mt-2 w-60 rounded-xl border border-[#E2E8F0] bg-white py-1.5 shadow-[0_8px_24px_rgba(15,23,42,0.10)]"
          >
            <div className="border-b border-[#E2E8F0] px-3.5 py-2.5">
              <p className="truncate text-xs font-semibold text-[#0F172A]">{userName}</p>
              <p className="truncate text-[11px] text-[#475569]">{userEmail}</p>
            </div>

            <div className="py-1">
              <Link
                href="/settings/business"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#0F172A] transition-colors hover:bg-[#E6F7F4] hover:text-[#0D9488]"
              >
                <Settings className="h-4 w-4 text-[#475569]" aria-hidden="true" />
                <span>Pengaturan Akun &amp; Usaha</span>
              </Link>
            </div>

            <div className="border-t border-[#E2E8F0] pt-1">
              {logoutError && (
                <p
                  role="alert"
                  className="mx-2 mb-1 rounded-md bg-[#FEF2F2] px-2.5 py-1.5 text-xs text-[#DC2626]"
                >
                  {logoutError}
                </p>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                disabled={loggingOut}
                aria-label="Keluar dari akun"
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm font-medium text-[#DC2626] transition-colors hover:bg-[#FEF2F2] disabled:opacity-50"
              >
                {loggingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{loggingOut ? 'Sedang keluar...' : 'Keluar'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
