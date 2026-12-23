const idrFormatter = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

/** Format integer Rupiah amount consistently for display. */
export function formatIdr(amount: number): string {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError(`Nominal Rupiah harus berupa integer aman: ${amount}`);
  }
  return idrFormatter.format(amount);
}

/** Format integer quantity consistently. */
export function formatQuantity(quantity: number): string {
  if (!Number.isSafeInteger(quantity)) {
    throw new RangeError(`Kuantitas harus berupa integer aman: ${quantity}`);
  }
  return numberFormatter.format(quantity);
}

/**
 * Convert percentage (e.g. 15.5%) to basis points integer (1550) without float drift.
 */
export function percentToBps(percent: number): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new RangeError(`Persentase harus berada di rentang 0-100: ${percent}`);
  }
  return Math.round((percent + Number.EPSILON) * 100);
}

/** Format basis points integer (1550) to readable percentage string ("15,5%"). */
export function formatBps(bps: number): string {
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000) {
    throw new RangeError(`Basis points harus 0-10000: ${bps}`);
  }
  const value = bps / 100;
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(value)}%`;
}

/**
 * Calculate commission amount in integer IDR from gross amount and basis points
 * using deterministic half-up rounding via BigInt to avoid float precision issues.
 */
export function calculateBpsAmount(amount: number, bps: number): number {
  if (!Number.isSafeInteger(amount) || amount < 0) {
    throw new RangeError(`Nominal dasar harus integer non-negatif: ${amount}`);
  }
  if (!Number.isSafeInteger(bps) || bps < 0 || bps > 10000) {
    throw new RangeError(`Basis points harus integer 0-10000: ${bps}`);
  }
  const result = (BigInt(amount) * BigInt(bps) + 5000n) / 10000n;
  return Number(result);
}
