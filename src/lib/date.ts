const DEFAULT_TIMEZONE = 'Asia/Makassar';

/** Return current timestamp as canonical UTC ISO-8601 string for database storage. */
export function nowUtcIso(): string {
  return new Date().toISOString();
}

/** Return today's YYYY-MM-DD date string in the business timezone (default Asia/Makassar). */
export function todayBusinessDate(timezone = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Format a UTC ISO string or Date in the business timezone (default Asia/Makassar). */
export function formatBusinessDateTime(
  value: string | Date,
  timezone = DEFAULT_TIMEZONE
): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Timestamp tidak valid: ${String(value)}`);
  }

  return new Intl.DateTimeFormat('id-ID', {
    timeZone: timezone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

/** Format a UTC ISO string or YYYY-MM-DD date string as Indonesian calendar date. */
export function formatBusinessDate(
  value: string | Date,
  timezone = DEFAULT_TIMEZONE
): string {
  const date =
    typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
      ? new Date(`${value}T00:00:00+08:00`)
      : typeof value === 'string'
        ? new Date(value)
        : value;

  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Tanggal tidak valid: ${String(value)}`);
  }

  return new Intl.DateTimeFormat('id-ID', {
    timeZone: timezone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Convert a local YYYY-MM-DD date string in Asia/Makassar (UTC+8)
 * to UTC start/end ISO boundaries for accurate SQLite timestamp filtering.
 */
export function witaDateRangeToUtc(
  startDate: string,
  endDate: string
): { startUtc: string; endUtc: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    throw new RangeError('Format tanggal harus YYYY-MM-DD');
  }
  const start = new Date(`${startDate}T00:00:00.000+08:00`);
  const end = new Date(`${endDate}T23:59:59.999+08:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    throw new RangeError('Rentang tanggal tidak valid');
  }
  return {
    startUtc: start.toISOString(),
    endUtc: end.toISOString(),
  };
}

/** Return YYYYMM string in business timezone (Asia/Makassar) for document numbering. */
export function getBusinessYearMonth(
  date: Date = new Date(),
  timezone = DEFAULT_TIMEZONE
): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  return `${year}${month}`;
}
