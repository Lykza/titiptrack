'use client';

import * as React from 'react';
import { SidebarNav } from './sidebar';
import { Header } from './header';
import { MobileDrawer } from './mobile-drawer';

interface AppShellProps {
  userName: string;
  userEmail: string;
  plan?: 'FREE' | 'PRO';
  children: React.ReactNode;
}

const SIDEBAR_STORAGE_KEY = 'titiptrack-sidebar-collapsed';
const SIDEBAR_EVENT = 'titiptrack-sidebar-change';

function subscribeSidebar(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function getSidebarServerSnapshot(): boolean {
  return false;
}

export function AppShell({ userName, userEmail, plan = 'FREE', children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const collapsed = React.useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getSidebarServerSnapshot
  );

  function toggleSidebar() {
    const next = !collapsed;
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage access issues
    }
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  }

  return (
    <div className="flex min-h-screen bg-[#EDF6F5] text-[#0F292E]">
      <aside
        className={`relative z-40 hidden shrink-0 bg-[#0F766E] transition-[width] duration-200 ease-in-out lg:block ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarNav collapsed={collapsed} onToggleCollapse={toggleSidebar} plan={plan} />
        </div>
      </aside>

      <MobileDrawer open={mobileOpen} onClose={() => setMobileOpen(false)} plan={plan} />

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          userName={userName}
          userEmail={userEmail}
          onOpenMobileMenu={() => setMobileOpen(true)}
        />
        <main className="flex-1 p-4 lg:p-6">
          <div className="w-full">{children}</div>
        </main>
      </div>
    </div>
  );
}
