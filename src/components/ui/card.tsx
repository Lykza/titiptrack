import * as React from 'react';

export interface CardProps {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function Card({
  title,
  description,
  actions,
  children,
  className = '',
  bodyClassName = 'p-5',
}: CardProps) {
  return (
    <section
      className={`min-w-0 rounded-2xl border border-[#D7E8E5] bg-white shadow-[0_4px_20px_rgba(15,118,110,0.06)] ${className}`}
    >
      {(title || description || actions) && (
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2EEEC] px-5 py-4">
          <div className="space-y-0.5">
            {title && <h2 className="text-base font-semibold text-[#0F292E]">{title}</h2>}
            {description && <p className="text-sm text-[#4E6B6E]">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
