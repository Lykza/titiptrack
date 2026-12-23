import * as React from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  options: SelectOption[];
  helperText?: string;
  error?: string;
}

export function Select({
  label,
  options,
  helperText,
  error,
  id,
  className = '',
  required,
  ...props
}: SelectProps) {
  const generatedId = React.useId();
  const selectId = id || generatedId;
  const errorId = `${selectId}-error`;
  const helperId = `${selectId}-helper`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={selectId} className="block text-sm font-medium text-[#0F292E]">
        {label}
        {required && (
          <span className="ml-1 text-[#DC2626]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <div className="relative">
        <select
          id={selectId}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={`block w-full appearance-none rounded-xl border bg-white py-2 pl-3 pr-11 text-sm text-[#0F292E] transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:cursor-not-allowed disabled:bg-[#EDF6F5] disabled:text-[#82A0A3] ${
            error
              ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/30'
              : 'border-[#D7E8E5] focus:border-[#0D9488] focus:ring-[#0D9488]/25'
          } ${className}`}
          {...props}
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value} disabled={opt.disabled}>
              {opt.label}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-y-px right-px flex w-9 items-center justify-center rounded-r-[11px] border-l ${
            error
              ? 'border-[#DC2626]/40 bg-[#FEF2F2]/60 text-[#DC2626]'
              : 'border-[#D7E8E5] bg-[#F2FAF9] text-[#4E6B6E]'
          }`}
        >
          <ChevronDown className="h-4 w-4" />
        </span>
      </div>
      {error ? (
        <p id={errorId} className="text-xs font-medium text-[#DC2626]" role="alert">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-[#4E6B6E]">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
