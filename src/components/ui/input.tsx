import * as React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helperText?: string;
  error?: string;
}

export function Input({
  label,
  helperText,
  error,
  id,
  className = '',
  required,
  ...props
}: InputProps) {
  const generatedId = React.useId();
  const inputId = id || generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-[#0F292E]">
        {label}
        {required && (
          <span className="ml-1 text-[#DC2626]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        id={inputId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={`block w-full rounded-xl border bg-white px-3 py-2 text-sm text-[#0F292E] placeholder:text-[#82A0A3] transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:cursor-not-allowed disabled:bg-[#EDF6F5] disabled:text-[#82A0A3] ${
          error
            ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/30'
            : 'border-[#D7E8E5] focus:border-[#0D9488] focus:ring-[#0D9488]/25'
        } ${className}`}
        {...props}
      />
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
