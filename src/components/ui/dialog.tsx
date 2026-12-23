'use client';

import * as React from 'react';
import { X } from 'lucide-react';
import { Button } from './button';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
}

export function Dialog({ open, onClose, title, description, children, footer }: DialogProps) {
  const ref = React.useRef<HTMLDialogElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          onClose();
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-h-[90vh] max-w-md overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white p-0 text-[#0F172A] shadow-lg backdrop:bg-[#0F172A]/40"
    >
      <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-5 py-4">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[#0F172A]">{title}</h2>
          {description && <p className="text-sm text-[#475569]">{description}</p>}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          aria-label="Tutup dialog"
          className="-mr-1.5 -mt-1"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
      {children && <div className="px-5 py-4 text-sm text-[#0F172A]">{children}</div>}
      {footer && (
        <div className="flex items-center justify-end gap-2 border-t border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3">
          {footer}
        </div>
      )}
    </dialog>
  );
}
