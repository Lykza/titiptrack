import * as React from 'react';
import { AlertCircle, CheckCircle2, Clock, Info, XCircle } from 'lucide-react';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-[#EDF6F5] text-[#4E6B6E] border-[#D7E8E5]',
  primary: 'bg-[#CCFBF1] text-[#0F766E] border-[#99F6E4]',
  success: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
  warning: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  danger: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
  info: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]',
};

const toneIcons: Record<BadgeTone, React.ComponentType<{ className?: string }> | null> = {
  neutral: null,
  primary: Clock,
  success: CheckCircle2,
  warning: AlertCircle,
  danger: XCircle,
  info: Info,
};

export interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  showIcon?: boolean;
  className?: string;
}

export function Badge({ tone = 'neutral', children, showIcon = true, className = '' }: BadgeProps) {
  const Icon = showIcon ? toneIcons[tone] : null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${toneClasses[tone]} ${className}`}
    >
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{children}</span>
    </span>
  );
}
