import { describe, expect, it } from "bun:test";

import {
  QUALITIES,
  below,
  createPace,
  tierFor,
} from "../../../src/client/scene/quality.ts";

describe("how much work a device is given", () => {
  it("starts a laptop with everything and a phone with less", () => {
    expect(tierFor({ cores: 10, touch: false })).toBe("full");
    expect(tierFor({ cores: 4, touch: false })).toBe("lean");
    expect(tierFor({ cores: 8, touch: true })).toBe("lean");
    expect(tierFor({ cores: 6, touch: true })).toBe("plain");
  });

  it("steps down one tier at a time, and then no further", () => {
    expect(below("full")).toBe("lean");
    expect(below("lean")).toBe("plain");
    expect(below("plain")).toBeNull();
  });

  it("asks less of each tier than of the one above", () => {
    expect(QUALITIES.full.growth).toBeGreaterThan(QUALITIES.lean.growth);
    expect(QUALITIES.lean.growth).toBeGreaterThan(QUALITIES.plain.growth);
    expect(QUALITIES.full.shadows).toBeGreaterThan(QUALITIES.plain.shadows);
    expect(QUALITIES.plain.worked).toBeFalsy();
  });
});

describe("how frames are timed", () => {
  const FAST = 1 / 60;
  const SLOW = 1 / 15;

  it("says nothing while frames keep up", () => {
    const pace = createPace();
    const said = Array.from({ length: 600 }, () => pace.tooSlow(FAST));

    expect(said.some(Boolean)).toBeFalsy();
  });

  it("speaks up once frames have been slow for a few seconds", () => {
    const pace = createPace();
    const said = Array.from({ length: 60 }, () => pace.tooSlow(SLOW));

    expect(said.slice(0, 30).some(Boolean)).toBeFalsy();
    expect(said.filter(Boolean)).toHaveLength(1);
  });

  it("holds no slow frames against a device while its window is being dragged", () => {
    const pace = createPace();

    // Slow frames for longer than it takes to speak up, with a new size
    // at every one.
    const said = Array.from({ length: 120 }, () => {
      pace.again();

      return pace.tooSlow(SLOW);
    });

    expect(said.some(Boolean)).toBeFalsy();
  });

  it("starts counting again whenever a frame keeps up", () => {
    const pace = createPace();

    const said = Array.from({ length: 300 }, (_, index) =>
      pace.tooSlow(index % 20 === 0 ? FAST : SLOW)
    );

    expect(said.some(Boolean)).toBeFalsy();
  });

  it("does not count a stall, such as a tab left in the background", () => {
    const pace = createPace();
    const said = Array.from({ length: 50 }, () => pace.tooSlow(4));

    expect(said.some(Boolean)).toBeFalsy();
  });
});
