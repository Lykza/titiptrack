export const DEFAULT_PAGE_SIZE = 15;
export const PAGE_SIZE_OPTIONS = [15, 25, 50] as const;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface PaginatedResult<T> {
  pagedItems: T[];
  totalItems: number;
  totalPages: number;
  currentPage: number;
  startItem: number;
  endItem: number;
}

/** Slice a list cleanly for a requested 1-based page and clamp out-of-range page numbers. */
export function paginateItems<T>(
  items: T[],
  requestedPage: number,
  pageSize = DEFAULT_PAGE_SIZE
): PaginatedResult<T> {
  const safeSize = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : DEFAULT_PAGE_SIZE;
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safeSize));
  const currentPage = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);

  if (totalItems === 0) {
    return {
      pagedItems: [],
      totalItems: 0,
      totalPages: 1,
      currentPage: 1,
      startItem: 0,
      endItem: 0,
    };
  }

  const offset = (currentPage - 1) * safeSize;
  const pagedItems = items.slice(offset, offset + safeSize);

  return {
    pagedItems,
    totalItems,
    totalPages,
    currentPage,
    startItem: offset + 1,
    endItem: offset + pagedItems.length,
  };
}

export function matchesDateRange(date: string, dateFrom: string, dateTo: string): boolean {
  if (dateFrom && date < dateFrom) return false;
  if (dateTo && date > dateTo) return false;
  return true;
}

export function matchesPeriodOverlap(
  periodStart: string,
  periodEnd: string,
  dateFrom: string,
  dateTo: string
): boolean {
  if (dateFrom && periodEnd < dateFrom) return false;
  if (dateTo && periodStart > dateTo) return false;
  return true;
}

export function parseIsoDateParam(value: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return ISO_DATE_RE.test(trimmed) ? trimmed : undefined;
}
