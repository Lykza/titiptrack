'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { SidebarNav } from './sidebar';
import { Button } from '@/components/ui/button';

interface MobileDrawerProps {
  open: boolean;
  onClose: () => void;
  plan?: 'FREE' | 'PRO';
}

export function MobileDrawer({ open, onClose, plan = 'FREE' }: MobileDrawerProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Menu navigasi">
      <div
        className="fixed inset-0 bg-[#0F172A]/40"
        aria-hidden="true"
        onClick={onClose}
      />
      <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#0F766E] shadow-xl">
        <div className="absolute right-2 top-3 z-20">
          <Button
            variant="ghost"
            size="sm"
            onClick={onClose}
            aria-label="Tutup menu"
            className="text-white hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        <SidebarNav onNavigate={onClose} plan={plan} />
      </div>
    </div>
  );
}
