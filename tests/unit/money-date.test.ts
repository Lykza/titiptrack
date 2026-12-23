import { describe, expect, it } from 'vitest';
import {
  calculateBpsAmount,
  formatBps,
  formatIdr,
  formatQuantity,
  percentToBps,
} from '@/lib/money';
import {
  formatBusinessDate,
  getBusinessYearMonth,
  witaDateRangeToUtc,
} from '@/lib/date';

describe('money utilities', () => {
  it('formats integer IDR amounts cleanly', () => {
    expect(formatIdr(0)).toContain('0');
    expect(formatIdr(150000)).toContain('150.000');
  });

  it('rejects non-integer amounts', () => {
    expect(() => formatIdr(100.5)).toThrow(RangeError);
    expect(() => formatQuantity(1.25)).toThrow(RangeError);
  });

  it('converts percentages to basis points and computes half-up without float drift', () => {
    expect(percentToBps(15)).toBe(1500);
    expect(percentToBps(12.75)).toBe(1275);
    expect(formatBps(1275)).toBe('12,75%');

    // 100_000 * 15% = 15_000
    expect(calculateBpsAmount(100_000, 1500)).toBe(15_000);
    // 105 * 10% (1000 bps) = 10.5 -> half-up = 11
    expect(calculateBpsAmount(105, 1000)).toBe(11);
    // 104 * 10% = 10.4 -> 10
    expect(calculateBpsAmount(104, 1000)).toBe(10);
  });
});

describe('date utilities (Asia/Makassar)', () => {
  it('converts WITA calendar date range to exact UTC boundaries', () => {
    const { startUtc, endUtc } = witaDateRangeToUtc('2026-12-16', '2026-12-16');
    expect(startUtc).toBe('2026-12-15T16:00:00.000Z');
    expect(endUtc).toBe('2026-12-16T15:59:59.999Z');
  });

  it('rejects invalid date ranges', () => {
    expect(() => witaDateRangeToUtc('2026-12-16', '2026-12-15')).toThrow(RangeError);
    expect(() => witaDateRangeToUtc('16-12-2026', '2026-12-16')).toThrow(RangeError);
  });

  it('extracts business year-month in Asia/Makassar', () => {
    // 2026-12-31T17:00:00Z is already 2027-01-01 01:00:00 in WITA (UTC+8)
    const utcLateDec = new Date('2026-12-31T17:00:00.000Z');
    expect(getBusinessYearMonth(utcLateDec)).toBe('202701');
    expect(formatBusinessDate('2026-12-16')).toContain('2026');
  });
});
