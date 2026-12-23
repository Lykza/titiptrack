import { describe, expect, it } from 'vitest';
import {
  matchesDateRange,
  matchesPeriodOverlap,
  paginateItems,
  parseIsoDateParam,
} from '@/lib/pagination';

describe('pagination & date-range filter helpers', () => {
  it('paginates arrays and clamps out-of-range page numbers safely', () => {
    const empty = paginateItems([], 3, 15);
    expect(empty).toEqual({
      pagedItems: [],
      totalItems: 0,
      totalPages: 1,
      currentPage: 1,
      startItem: 0,
      endItem: 0,
    });

    const items = Array.from({ length: 35 }, (_, idx) => idx + 1);
    const page2 = paginateItems(items, 2, 15);
    expect(page2.totalPages).toBe(3);
    expect(page2.currentPage).toBe(2);
    expect(page2.startItem).toBe(16);
    expect(page2.endItem).toBe(30);
    expect(page2.pagedItems).toHaveLength(15);
    expect(page2.pagedItems[0]).toBe(16);

    const clamped = paginateItems(items, 99, 15);
    expect(clamped.currentPage).toBe(3);
    expect(clamped.startItem).toBe(31);
    expect(clamped.endItem).toBe(35);
    expect(clamped.pagedItems).toEqual([31, 32, 33, 34, 35]);

    const invalidPage = paginateItems(items, 0, 15);
    expect(invalidPage.currentPage).toBe(1);
    expect(invalidPage.pagedItems[0]).toBe(1);
  });

  it('filters single dates and overlapping reconciliation periods inclusively', () => {
    expect(matchesDateRange('2026-12-10', '2026-12-01', '2026-12-15')).toBe(true);
    expect(matchesDateRange('2026-12-10', '2026-12-10', '2026-12-10')).toBe(true);
    expect(matchesDateRange('2026-11-30', '2026-12-01', '')).toBe(false);
    expect(matchesDateRange('2026-12-16', '', '2026-12-15')).toBe(false);

    expect(matchesPeriodOverlap('2026-12-01', '2026-12-10', '2026-12-05', '2026-12-20')).toBe(true);
    expect(matchesPeriodOverlap('2026-12-01', '2026-12-04', '2026-12-05', '2026-12-20')).toBe(false);
    expect(matchesPeriodOverlap('2026-12-21', '2026-12-25', '2026-12-05', '2026-12-20')).toBe(false);
  });

  it('parses ISO date query parameters safely', () => {
    expect(parseIsoDateParam('2026-12-21')).toBe('2026-12-21');
    expect(parseIsoDateParam(' 2026-12-21 ')).toBe('2026-12-21');
    expect(parseIsoDateParam('21-12-2026')).toBeUndefined();
    expect(parseIsoDateParam('')).toBeUndefined();
    expect(parseIsoDateParam(null)).toBeUndefined();
  });
});
