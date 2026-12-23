'use client';

import * as React from 'react';
import { createPortal } from 'react-dom';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Crown, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import {
  AgreementsIcon,
  ConsignmentsIcon,
  DashboardIcon,
  InventoryIcon,
  InvoicesIcon,
  PartnersIcon,
  PaymentsIcon,
  ProductsIcon,
  ReconciliationsIcon,
  ReportsIcon,
  ReturnsIcon,
  SettingsIcon,
} from '@/components/icons/duotone-icons';
import { APP_NAV_GROUPS, type NavIconKey } from '@/lib/navigation';

const iconMap: Record<NavIconKey, React.ComponentType<{ className?: string }>> = {
  dashboard: DashboardIcon,
  products: ProductsIcon,
  partners: PartnersIcon,
  agreements: AgreementsIcon,
  consignments: ConsignmentsIcon,
  inventory: InventoryIcon,
  reconciliations: ReconciliationsIcon,
  returns: ReturnsIcon,
  invoices: InvoicesIcon,
  payments: PaymentsIcon,
  reports: ReportsIcon,
  settings: SettingsIcon,
};

interface SidebarNavProps {
  onNavigate?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  plan?: 'FREE' | 'PRO';
}

export function SidebarNav({
  onNavigate,
  collapsed = false,
  onToggleCollapse,
  plan = 'FREE',
}: SidebarNavProps) {
  const pathname = usePathname();
  const [pendingNav, setPendingNav] = React.useState<{
    href: string;
    fromPathname: string;
  } | null>(null);
  const [tooltip, setTooltip] = React.useState<{
    label: string;
    top: number;
    left: number;
  } | null>(null);

  const isNavigating =
    pendingNav !== null && pendingNav.fromPathname === pathname && pendingNav.href !== pathname;
  const activePath = isNavigating ? pendingNav.href : pathname;

  function showTooltip(event: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>, label: string) {
    if (!collapsed) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    });
  }

  function hideTooltip() {
    setTooltip(null);
  }

  React.useEffect(() => {
    if (!tooltip) return;
    const clear = () => setTooltip(null);
    window.addEventListener('scroll', clear, true);
    window.addEventListener('resize', clear);
    return () => {
      window.removeEventListener('scroll', clear, true);
      window.removeEventListener('resize', clear);
    };
  }, [tooltip]);

  return (
    <div className="flex h-full flex-col bg-[#0F766E] text-white">
      <div
        className={`flex h-14 items-center border-b border-white/15 ${
          collapsed ? 'justify-center px-2' : 'justify-between gap-2 px-4'
        }`}
      >
        {collapsed && onToggleCollapse ? (
          <button
            type="button"
            onClick={() => {
              hideTooltip();
              onToggleCollapse();
            }}
            onMouseEnter={(e) => showTooltip(e, 'Perluas sidebar')}
            onMouseLeave={hideTooltip}
            onFocus={(e) => showTooltip(e, 'Perluas sidebar')}
            onBlur={hideTooltip}
            aria-label="Perluas sidebar"
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white/90 transition-colors duration-150 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
          >
            <PanelLeftOpen className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-2.5">
              <Image
                src="/logo-mark.png"
                alt="Logo TitipTrack"
                width={36}
                height={36}
                priority
                unoptimized
                className="h-9 w-9 shrink-0 rounded-lg drop-shadow-[0_2px_6px_rgba(0,0,0,0.18)]"
              />
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-semibold text-white">TitipTrack</p>
                <p className="truncate text-xs text-teal-100/80">Manajemen Titip Jual</p>
              </div>
            </div>
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Tutup sidebar"
                title="Tutup sidebar"
                className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/80 transition-colors duration-150 hover:bg-white/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 lg:inline-flex"
              >
                <PanelLeftClose className="h-4.5 w-4.5" aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </div>

      <nav
        aria-label="Navigasi utama"
        className={`flex-1 space-y-5 overflow-y-auto overflow-x-hidden py-6 pr-0 ${
          collapsed ? 'pl-2.5' : 'pl-3.5'
        }`}
      >
        {APP_NAV_GROUPS.map((group, idx) => (
          <div key={group.label ?? `group-${idx}`} className="space-y-1">
            {group.label && !collapsed && (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-teal-100/60">
                {group.label}
              </p>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = iconMap[item.icon];
                const isActive =
                  item.href === '/' ? activePath === '/' : activePath.startsWith(item.href);

                if (!item.enabled) {
                  return (
                    <li key={item.href} className={collapsed ? 'mr-2.5' : 'mr-3'}>
                      <span
                        aria-disabled="true"
                        onMouseEnter={(e) => showTooltip(e, item.label)}
                        onMouseLeave={hideTooltip}
                        title={
                          collapsed ? undefined : 'Tersedia pada fase implementasi berikutnya'
                        }
                        className={`flex cursor-not-allowed items-center rounded-xl py-2 text-sm text-white/40 ${
                          collapsed ? 'justify-center px-2' : 'justify-between px-3'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                          {!collapsed && <span>{item.label}</span>}
                        </span>
                      </span>
                    </li>
                  );
                }

                return (
                  <li
                    key={item.href}
                    className={isActive ? 'relative z-10' : collapsed ? 'mr-2.5' : 'mr-3'}
                  >
                    <Link
                      href={item.href}
                      onClick={() => {
                        if (item.href !== pathname) {
                          setPendingNav({ href: item.href, fromPathname: pathname });
                        }
                        hideTooltip();
                        onNavigate?.();
                      }}
                      onMouseEnter={(e) => showTooltip(e, item.label)}
                      onMouseLeave={hideTooltip}
                      onFocus={(e) => showTooltip(e, item.label)}
                      onBlur={hideTooltip}
                      aria-current={isActive ? 'page' : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      className={`relative flex items-center py-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                        collapsed ? 'justify-center px-2.5' : 'gap-2.5 px-3.5'
                      } ${
                        isActive
                          ? 'mr-3 rounded-xl bg-[#EDF6F5] font-semibold text-[#0F766E] [--icon-detail:#0F766E] [--icon-body:#5EEAD4] lg:mr-0 lg:rounded-l-full lg:rounded-r-none'
                          : 'rounded-xl font-medium text-white/90 [--icon-detail:#FFFFFF] [--icon-body:#5EEAD48C] hover:bg-white/12 hover:text-white hover:[--icon-body:#99F6E4B8]'
                      }`}
                    >
                      {isActive && (
                        <>
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -top-5 right-0 hidden h-5 w-5 lg:block"
                            style={{
                              background:
                                'radial-gradient(circle at 0 0, transparent 20px, #EDF6F5 20.5px)',
                            }}
                          />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -bottom-5 right-0 hidden h-5 w-5 lg:block"
                            style={{
                              background:
                                'radial-gradient(circle at 0 100%, transparent 20px, #EDF6F5 20.5px)',
                            }}
                          />
                        </>
                      )}
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="border-t border-white/15 p-3">
          {plan === 'PRO' ? (
            <Link
              href="/settings/business#paket"
              onClick={() => onNavigate?.()}
              className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-white/15"
            >
              <span className="inline-flex items-center gap-1.5">
                <Crown className="h-3.5 w-3.5 text-[#5EEAD4]" aria-hidden="true" />
                Paket Pro
              </span>
              <span className="text-[11px] text-teal-100/80">Aktif</span>
            </Link>
          ) : (
            <Link
              href="/settings/business#paket"
              onClick={() => onNavigate?.()}
              className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs transition-colors hover:bg-white/18"
            >
              <span className="font-medium text-white/90">Paket Gratis</span>
              <span className="rounded-md bg-[#CCFBF1] px-2 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                Upgrade Pro
              </span>
            </Link>
          )}
        </div>
      )}

      {isNavigating &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-x-0 top-0 z-[9998] h-0.5 overflow-hidden bg-[#CCFBF1]"
          >
            <div className="h-full w-1/2 animate-pulse bg-[#0D9488]" />
          </div>,
          document.body
        )}

      {collapsed &&
        tooltip &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{ top: tooltip.top, left: tooltip.left }}
            className="pointer-events-none fixed z-[9999] -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#0F292E] px-3 py-1.5 text-xs font-medium text-white shadow-[0_8px_20px_rgba(15,41,46,0.22)] ring-1 ring-white/10"
          >
            <span
              aria-hidden="true"
              className="absolute -left-1.5 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rotate-45 bg-[#0F292E]"
            />
            <span className="relative">{tooltip.label}</span>
          </div>,
          document.body
        )}
    </div>
  );
}
