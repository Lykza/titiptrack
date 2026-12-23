import * as React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

const alertClasses: Record<AlertTone, string> = {
  info: 'bg-[#F0F9FF] border-[#BAE6FD] text-[#0369A1]',
  success: 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]',
  warning: 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]',
  danger: 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]',
};

const alertIcons: Record<AlertTone, React.ComponentType<{ className?: string }>> = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  danger: AlertCircle,
};

export interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

export function Alert({ tone = 'info', title, children, className = '' }: AlertProps) {
  const Icon = alertIcons[tone];

  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-md border px-3.5 py-3 text-sm ${alertClasses[tone]} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        <div className="text-sm">{children}</div>
      </div>
    </div>
  );
}
