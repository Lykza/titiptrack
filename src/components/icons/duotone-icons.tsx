import * as React from 'react';

export type DuotoneIconProps = React.SVGProps<SVGSVGElement>;

export function DashboardIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <rect x="3" y="3" width="8" height="10" rx="2.4" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="13" y="11" width="8" height="10" rx="2.4" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="13" y="3" width="8" height="6" rx="2.2" fill="var(--icon-detail, currentColor)" />
      <rect x="3" y="15" width="8" height="6" rx="2.2" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function ProductsIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M3.8 8.5L12 12.8l8.2-4.3v7.4a2.4 2.4 0 0 1-1.26 2.1l-5.94 3.1a2.1 2.1 0 0 1-2 0L5.06 18a2.4 2.4 0 0 1-1.26-2.1z" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <path d="M11 2.8a2.1 2.1 0 0 1 2 0l6.4 3.4a1.4 1.4 0 0 1 0 2.48L12 12.6 4.6 8.68a1.4 1.4 0 0 1 0-2.48z" fill="var(--icon-detail, currentColor)" />
      <rect x="11" y="11.8" width="2" height="9.3" rx="1" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function PartnersIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M4.5 10h15v8.4a2.6 2.6 0 0 1-2.6 2.6H7.1a2.6 2.6 0 0 1-2.6-2.6z" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <path d="M5.2 3.5h13.6a1.8 1.8 0 0 1 1.72 1.25l.9 2.9A1.8 1.8 0 0 1 19.7 10H4.3a1.8 1.8 0 0 1-1.72-2.35l.9-2.9A1.8 1.8 0 0 1 5.2 3.5z" fill="var(--icon-detail, currentColor)" />
      <path d="M9.5 21v-4.2a2.5 2.5 0 0 1 5 0V21z" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function AgreementsIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <rect x="4" y="3" width="16" height="18" rx="3" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="7.5" y="7" width="9" height="2" rx="1" fill="var(--icon-detail, currentColor)" />
      <rect x="7.5" y="11" width="6" height="2" rx="1" fill="var(--icon-detail, currentColor)" />
      <circle cx="15.8" cy="16.2" r="2.8" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function ConsignmentsIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M2.5 7.2A2.7 2.7 0 0 1 5.2 4.5h8.1A2.7 2.7 0 0 1 16 7.2v9.3H2.5z" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <path d="M15 8h3.3a2.2 2.2 0 0 1 1.84 1l1.5 2.3a2.2 2.2 0 0 1 .36 1.2v2.3a1.7 1.7 0 0 1-1.7 1.7H15z" fill="var(--icon-detail, currentColor)" />
      <circle cx="7.2" cy="17.5" r="2.5" fill="var(--icon-detail, currentColor)" />
      <circle cx="17.2" cy="17.5" r="2.5" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function InventoryIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <rect x="7.2" y="3" width="9.6" height="7.6" rx="2" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="2.5" y="12.2" width="8.6" height="8.3" rx="2" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="12.9" y="12.2" width="8.6" height="8.3" rx="2" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="10.6" y="3" width="2.8" height="3.4" rx="0.9" fill="var(--icon-detail, currentColor)" />
      <rect x="5.4" y="12.2" width="2.8" height="3.6" rx="0.9" fill="var(--icon-detail, currentColor)" />
      <rect x="15.8" y="12.2" width="2.8" height="3.6" rx="0.9" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function ReconciliationsIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <rect x="4" y="4.5" width="16" height="17" rx="3" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="8" y="2.5" width="8" height="4" rx="1.6" fill="var(--icon-detail, currentColor)" />
      <path d="M8.3 13.4a1.2 1.2 0 0 1 1.7 0l1.5 1.5 3.6-3.7a1.2 1.2 0 1 1 1.72 1.68l-4.46 4.55a1.2 1.2 0 0 1-1.7 0l-2.36-2.35a1.2 1.2 0 0 1 0-1.68z" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function ReturnsIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <circle cx="12" cy="12" r="9" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <path d="M7.5 6.7a1.2 1.2 0 0 1 1.2 1.2v2.1h2.1a1.2 1.2 0 1 1 0 2.4H7.5a1.2 1.2 0 0 1-1.2-1.2V7.9a1.2 1.2 0 0 1 1.2-1.2z" fill="var(--icon-detail, currentColor)" />
      <path d="M12.2 6.8a5.2 5.2 0 1 1-4.8 7.2 1.15 1.15 0 1 1 2.13-.88 2.9 2.9 0 1 0 2.67-4.02c-.9 0-1.7.4-2.25 1.05l-1.76-1.5A5.2 5.2 0 0 1 12.2 6.8z" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function InvoicesIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <rect x="4.5" y="2.5" width="15" height="19" rx="3" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="7.8" y="7" width="8.4" height="2" rx="1" fill="var(--icon-detail, currentColor)" />
      <rect x="7.8" y="11.2" width="8.4" height="2" rx="1" fill="var(--icon-detail, currentColor)" />
      <rect x="7.8" y="15.4" width="5.2" height="2" rx="1" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function PaymentsIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <rect x="2.5" y="4.8" width="19" height="14.4" rx="3" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="2.5" y="8.2" width="19" height="3.1" rx="0.6" fill="var(--icon-detail, currentColor)" />
      <rect x="5.8" y="14.2" width="5.8" height="2.2" rx="1" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function ReportsIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <rect x="2.5" y="2.5" width="19" height="19" rx="3.8" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="6.4" y="12.2" width="2.8" height="5.8" rx="1.3" fill="var(--icon-detail, currentColor)" />
      <rect x="10.6" y="8.4" width="2.8" height="9.6" rx="1.3" fill="var(--icon-detail, currentColor)" />
      <rect x="14.8" y="6" width="2.8" height="12" rx="1.3" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function SettingsIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M10.4 3h3.2l.5 2.1a6.4 6.4 0 0 1 1.6.66l1.85-1.15 2.26 2.26-1.15 1.85c.28.5.5 1.04.66 1.6l2.1.5v3.2l-2.1.5a6.4 6.4 0 0 1-.66 1.6l1.15 1.85-2.26 2.26-1.85-1.15a6.4 6.4 0 0 1-1.6.66l-.5 2.1h-3.2l-.5-2.1a6.4 6.4 0 0 1-1.6-.66l-1.85 1.15-2.26-2.26 1.15-1.85a6.4 6.4 0 0 1-.66-1.6l-2.1-.5v-3.2l2.1-.5c.16-.56.38-1.1.66-1.6L4.19 6.87 6.45 4.6l1.85 1.15c.5-.28 1.04-.5 1.6-.66z" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <circle cx="12" cy="12.2" r="3.5" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function HistoryIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <circle cx="12" cy="12" r="9" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <path d="M12 6.8a1.2 1.2 0 0 1 1.2 1.2v3.5l2.7 1.6a1.2 1.2 0 1 1-1.2 2.08l-3.3-1.92a1.2 1.2 0 0 1-.6-1.04V8a1.2 1.2 0 0 1 1.2-1.2z" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function CheckCircleIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <circle cx="12" cy="12" r="9" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <path d="M16.35 8.65a1.2 1.2 0 0 1 0 1.7l-5.05 5.05a1.2 1.2 0 0 1-1.7 0l-2.45-2.45a1.2 1.2 0 1 1 1.7-1.7l1.6 1.6 4.2-4.2a1.2 1.2 0 0 1 1.7 0z" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function AlertCircleIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <circle cx="12" cy="12" r="9" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="10.8" y="6.6" width="2.4" height="6.6" rx="1.2" fill="var(--icon-detail, currentColor)" />
      <circle cx="12" cy="16.3" r="1.35" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function TrendingUpIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <rect x="2.5" y="3" width="19" height="18" rx="3.5" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <path d="M14.2 7.5h4.3a1.2 1.2 0 0 1 1.2 1.2V13a1.2 1.2 0 1 1-2.4 0v-1.45l-4.2 4.2a1.2 1.2 0 0 1-1.7 0L9.2 13.55l-2.75 2.75a1.2 1.2 0 1 1-1.7-1.7l3.6-3.6a1.2 1.2 0 0 1 1.7 0l2.2 2.2 3.35-3.35H14.2a1.2 1.2 0 1 1 0-2.4z" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}

export function ReceiptIcon({ className = "h-4 w-4", ...props }: DuotoneIconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className} {...props}>
      <path d="M5 4.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2V21l-2.5-1.7L14 21l-2-1.7L10 21l-2.5-1.7L5 21z" fill="var(--icon-body, color-mix(in srgb, currentColor 32%, transparent))" />
      <rect x="8" y="6.5" width="8" height="2" rx="1" fill="var(--icon-detail, currentColor)" />
      <rect x="8" y="10.4" width="8" height="2" rx="1" fill="var(--icon-detail, currentColor)" />
      <rect x="8" y="14.3" width="5" height="2" rx="1" fill="var(--icon-detail, currentColor)" />
    </svg>
  );
}
