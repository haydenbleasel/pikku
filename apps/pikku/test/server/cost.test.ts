import { describe, expect, it } from "bun:test";

import {
  PRICES,
  addUsage,
  cachedShare,
  costOf,
} from "../../src/server/mind/cost.ts";

const terra = PRICES.get("gpt-6.1-terra") ?? { cached: 0, input: 0, output: 0 };

describe("the cost of a turn", () => {
  it("charges cached input at the cached rate and the rest in full", () => {
    const usage = {
      cached: 900_000,
      input: 1_000_000,
      output: 0,
      reasoning: 0,
    };

    expect(costOf(usage, terra)).toBeCloseTo(0.1 + 0.045, 10);
  });

  it("charges output, which already includes the reasoning", () => {
    const usage = { cached: 0, input: 0, output: 200_000, reasoning: 150_000 };

    expect(costOf(usage, terra)).toBeCloseTo(1, 10);
  });

  it("works out how much of the input was cached", () => {
    const usage = { cached: 750, input: 1000, output: 10, reasoning: 0 };

    expect(cachedShare(usage)).toBe(0.75);
    expect(cachedShare({ ...usage, cached: 0, input: 0 })).toBe(0);
  });

  it("adds usage up", () => {
    const usage = { cached: 1, input: 2, output: 3, reasoning: 4 };

    expect(addUsage(usage, usage)).toStrictEqual({
      cached: 2,
      input: 4,
      output: 6,
      reasoning: 8,
    });
  });
});
