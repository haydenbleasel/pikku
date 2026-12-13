/**
 * Small sums for the report. With nothing to count a sum is 0, and each of
 * the others is NaN.
 */

export const sum = (values: readonly number[]): number => {
  let total = 0;

  for (const value of values) {
    total += value;
  }

  return total;
};

export const mean = (values: readonly number[]): number =>
  values.length === 0 ? Number.NaN : sum(values) / values.length;

/**
 * The value that the given percentage of the values are at or below, by the
 * nearest-rank method: with 100 values, the 95th percentile is the 95th
 * smallest.
 */
export const percentile = (
  values: readonly number[],
  percent: number
): number => {
  if (values.length === 0) {
    return Number.NaN;
  }

  const sorted = values.toSorted((a, b) => a - b);
  const rank = Math.ceil((percent / 100) * sorted.length);
  const index = Math.min(sorted.length, Math.max(1, rank)) - 1;

  return sorted[index] ?? Number.NaN;
};

export const median = (values: readonly number[]): number =>
  percentile(values, 50);
