'use client';

import * as React from 'react';
import { RotateCcw } from 'lucide-react';
import { Button } from './button';
import { Input } from './input';

export interface DateRangeFieldsProps {
  dateFrom: string;
  dateTo: string;
  onDateFromChange: (value: string) => void;
  onDateToChange: (value: string) => void;
  hasActiveFilter?: boolean;
  onReset?: () => void;
  fromLabel?: string;
  toLabel?: string;
}

export function DateRangeFields({
  dateFrom,
  dateTo,
  onDateFromChange,
  onDateToChange,
  hasActiveFilter = false,
  onReset,
  fromLabel = 'Dari Tanggal',
  toLabel = 'Sampai Tanggal',
}: DateRangeFieldsProps) {
  return (
    <>
      <Input
        label={fromLabel}
        type="date"
        value={dateFrom}
        onChange={(e) => onDateFromChange(e.target.value)}
      />
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <Input
            label={toLabel}
            type="date"
            value={dateTo}
            onChange={(e) => onDateToChange(e.target.value)}
          />
        </div>
        {hasActiveFilter && onReset && (
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={onReset}
            aria-label="Reset filter"
            title="Reset filter"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
        )}
      </div>
    </>
  );
}
