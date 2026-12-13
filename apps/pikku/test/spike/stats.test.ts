import { describe, expect, it } from "bun:test";

import { mean, median, percentile, sum } from "../../scripts/spike/stats.ts";

const oneToHundred = Array.from({ length: 100 }, (_, index) => index + 1);

describe("the sums for the report", () => {
  it("finds the 95th percentile of a hundred values at the 95th", () => {
    expect(percentile(oneToHundred, 95)).toBe(95);
    expect(percentile(oneToHundred.toReversed(), 95)).toBe(95);
  });

  it("finds the median", () => {
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2);
  });

  it("takes the largest value as the 95th percentile of a few", () => {
    expect(percentile([2, 9, 4], 95)).toBe(9);
  });

  it("adds and averages", () => {
    expect(sum([1, 2, 3])).toBe(6);
    expect(mean([1, 2, 3])).toBe(2);
  });

  it("has no answer for nothing", () => {
    expect(mean([])).toBeNaN();
    expect(percentile([], 95)).toBeNaN();
  });
});
