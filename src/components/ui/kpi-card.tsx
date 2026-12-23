import * as React from 'react';
import { Card } from '@/components/ui/card';

export type KpiIconTone = 'primary' | 'warning' | 'success' | 'danger' | 'neutral';

const iconToneClasses: Record<KpiIconTone, string> = {
  primary: 'bg-[#CCFBF1] text-[#0F766E] [--icon-detail:#0F766E] [--icon-body:#5EEAD4]',
  warning: 'bg-[#FEF3C7] text-[#B45309] [--icon-detail:#B45309] [--icon-body:#FCD34D]',
  success: 'bg-[#DCFCE7] text-[#15803D] [--icon-detail:#15803D] [--icon-body:#86EFAC]',
  danger: 'bg-[#FEE2E2] text-[#B91C1C] [--icon-detail:#B91C1C] [--icon-body:#FCA5A5]',
  neutral: 'bg-[#EDF6F5] text-[#4E6B6E] [--icon-detail:#4E6B6E] [--icon-body:#B9D7D3]',
};

export interface KpiCardProps {
  label: string;
  value: React.ReactNode;
  valueClassName?: string;
  icon?: React.ReactNode;
  iconTone?: KpiIconTone;
  footer?: React.ReactNode;
}

/**
 * Shared KPI summary card with tinted icon badge, subtle hover elevation, and
 * enlarged desktop typography/padding (`lg:p-6`, `lg:text-3xl`).
 */
export function KpiCard({
  label,
  value,
  valueClassName = 'text-[#0F292E]',
  icon,
  iconTone = 'primary',
  footer,
}: KpiCardProps) {
  return (
    <Card
      className="h-full transition-all duration-150 hover:border-[#99F6E4] hover:shadow-[0_8px_24px_rgba(15,118,110,0.09)]"
      bodyClassName="flex h-full flex-col p-5 lg:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-[#4E6B6E]">{label}</p>
        {icon && (
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconToneClasses[iconTone]}`}
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>
      <p
        className={`font-display mt-2 text-2xl font-bold leading-tight tracking-tight tabular-nums lg:mt-2.5 lg:text-[28px] ${valueClassName}`}
      >
        {value}
      </p>
      {footer && <div className="mt-auto pt-2.5">{footer}</div>}
    </Card>
  );
}
