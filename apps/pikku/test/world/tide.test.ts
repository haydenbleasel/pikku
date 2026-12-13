import { describe, expect, it } from "bun:test";

import { DAY_MS, HOUR, MINUTE } from "../../src/world/clock.ts";
import { MOON_MONTH_MS } from "../../src/world/moon.ts";
import {
  NEAP_SHARE,
  TIDE_PERIOD_MS,
  belowFor,
  tideAt,
  tideReachAt,
} from "../../src/world/tide.ts";

const SEED = 7;

/** A full moon, and the half moon a week after it. */
const FULL = Date.UTC(2024, 11, 15, 9, 2);
const HALF = FULL + MOON_MONTH_MS / 4;

/** The first high water at or after a moment, to the minute. */
const highAfter = (from: number): number => {
  let best = from;

  for (let at = from; at < from + TIDE_PERIOD_MS; at += MINUTE) {
    if (tideAt(at, SEED).level > tideAt(best, SEED).level) {
      best = at;
    }
  }

  return best;
};

describe("the size of the tide", () => {
  it("is one of the big ones about a full or a new moon, and not between", () => {
    expect(tideAt(FULL, SEED).spring).toBeTruthy();
    expect(tideAt(FULL + MOON_MONTH_MS / 2, SEED).spring).toBeTruthy();
    expect(tideAt(HALF, SEED).spring).toBeFalsy();
  });
});

describe("the tide", () => {
  it("comes in twice in a little over a day", () => {
    expect(TIDE_PERIOD_MS / HOUR).toBeCloseTo(12.42, 2);
    expect((2 * TIDE_PERIOD_MS - DAY_MS) / MINUTE).toBeCloseTo(50.5, 0);
  });

  it("is the same for everyone in a world, and not the same in another", () => {
    expect(tideAt(FULL, SEED)).toStrictEqual(tideAt(FULL, SEED));
    expect(tideAt(FULL, SEED).level).not.toBe(tideAt(FULL, SEED + 1).level);
  });

  it("goes from high to falling to low to rising, and round again", () => {
    const high = highAfter(FULL);
    const quarter = TIDE_PERIOD_MS / 4;

    const states = [0, 1, 2, 3, 4].map(
      (part) => tideAt(high + part * quarter, SEED).state
    );

    expect(states).toStrictEqual(["high", "falling", "low", "rising", "high"]);
  });

  it("is as far out at low water as it is in at high", () => {
    const high = highAfter(FULL);

    expect(tideAt(high, SEED).level).toBeCloseTo(
      -tideAt(high + TIDE_PERIOD_MS / 2, SEED).level,
      2
    );
  });

  it("is biggest at full and new moon, and smallest at the half moons", () => {
    expect(tideReachAt(FULL)).toBeCloseTo(1, 1);
    expect(tideReachAt(FULL + MOON_MONTH_MS / 2)).toBeCloseTo(1, 1);
    expect(tideReachAt(HALF)).toBeCloseTo(NEAP_SHARE, 1);
    expect(tideAt(highAfter(HALF), SEED).level).toBeLessThan(
      tideAt(highAfter(FULL), SEED).level
    );
  });

  it("says how long the sea stays below a mark", () => {
    const high = highAfter(FULL);
    const low = high + TIDE_PERIOD_MS / 2;
    const left = belowFor(low, SEED, -0.5);

    expect(belowFor(high, SEED, -0.5)).toBe(0);
    expect(left).toBeGreaterThan(HOUR);
    expect(left).toBeLessThan(3 * HOUR);
    expect(tideAt(low + left - 2 * MINUTE, SEED).level).toBeLessThan(-0.5);
    expect(tideAt(low + left + MINUTE, SEED).level).toBeGreaterThanOrEqual(
      -0.5
    );
  });
});
