'use client';

import * as React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { PAGE_SIZE_OPTIONS } from '@/lib/pagination';
import { Button } from './button';

export interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startItem: number;
  endItem: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

function buildPageNumbers(currentPage: number, totalPages: number): Array<number | 'ellipsis'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);

  return pages;
}

export function PaginationBar({
  currentPage,
  totalPages,
  totalItems,
  startItem,
  endItem,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  if (totalItems === 0) return null;

  const pageNumbers = buildPageNumbers(currentPage, totalPages);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2EEEC] pt-4 text-xs text-[#4E6B6E]">
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          Menampilkan <strong className="font-semibold text-[#0F292E]">{startItem}</strong>–
          <strong className="font-semibold text-[#0F292E]">{endItem}</strong> dari{' '}
          <strong className="font-semibold text-[#0F292E]">{totalItems}</strong> data
        </span>

        <label className="inline-flex items-center gap-1.5">
          <span>Baris:</span>
          <div className="relative inline-flex items-center">
            <select
              aria-label="Jumlah baris per halaman"
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="appearance-none rounded-lg border border-[#D7E8E5] bg-white py-1 pl-2.5 pr-8 text-xs font-medium text-[#0F292E] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25"
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-px right-px flex w-6 items-center justify-center rounded-r-[7px] border-l border-[#D7E8E5] bg-[#F2FAF9] text-[#4E6B6E]"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </span>
          </div>
        </label>
      </div>

      {totalPages > 1 && (
        <nav aria-label="Navigasi halaman" className="flex flex-wrap items-center gap-1">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </Button>

          {pageNumbers.map((entry, idx) =>
            entry === 'ellipsis' ? (
              <span key={`e-${idx}`} className="px-1.5 text-[#94A3B8]" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                onClick={() => onPageChange(entry)}
                aria-current={entry === currentPage ? 'page' : undefined}
                className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] ${
                  entry === currentPage
                    ? 'bg-[#0D9488] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
                }`}
              >
                {entry}
              </button>
            )
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
            aria-label="Halaman berikutnya"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </nav>
      )}
    </div>
  );
}
