import { describe, expect, it } from "bun:test";

import { anchorFor, readClock } from "../../src/server/clock-anchor.ts";

const NOON = 1_800_000_000_000;

describe("the server's clock", () => {
  it("is simply real time when the clock has never been sped up", () => {
    const anchor = anchorFor(null, 1, NOON);

    expect(readClock(anchor, NOON)).toBe(NOON);
    expect(readClock(anchor, NOON + 5000)).toBe(NOON + 5000);
  });

  it("keeps the stored anchor while the speed stays the same", () => {
    const stored = { realAt: 1000, scale: 20, worldAt: 50_000 };

    expect(anchorFor(stored, 20, NOON)).toBe(stored);
  });

  it("runs faster when sped up", () => {
    const anchor = anchorFor(null, 20, NOON);
    const start = readClock(anchor, NOON);

    expect(readClock(anchor, NOON + 1000) - start).toBe(20_000);
  });

  it("carries on from the same moment when the speed changes", () => {
    const fast = anchorFor(null, 20, NOON);
    const reached = readClock(fast, NOON + 60_000);

    const slow = anchorFor(fast, 1, NOON + 60_000);

    expect(readClock(slow, NOON + 60_000)).toBe(reached);
    expect(readClock(slow, NOON + 61_000)).toBe(reached + 1000);
  });
});
