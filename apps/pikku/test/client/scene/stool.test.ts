import { describe, expect, it } from "bun:test";

import {
  STOOL_HEIGHT,
  STOOL_RADIUS,
  stoolLiftAt,
} from "../../../src/client/scene/stool.ts";

describe("the stool at the writing desk", () => {
  it("is low and broad: a metre across, and a hand and a half off the floor", () => {
    expect(STOOL_RADIUS).toBe(0.5);
    expect(STOOL_HEIGHT).toBe(0.2);
  });

  it("holds Pikku at the height of its seat all over it, and a little way past its rim", () => {
    const lifts = [0, 0.25, STOOL_RADIUS, STOOL_RADIUS + 0.2].map((distance) =>
      stoolLiftAt(distance)
    );

    expect(lifts).toStrictEqual(lifts.map(() => STOOL_HEIGHT));
  });

  it("is a step up from the floor, taken over a stride and not at a jump", () => {
    const halfway = stoolLiftAt(STOOL_RADIUS + 0.35);

    expect(halfway).toBeCloseTo(STOOL_HEIGHT / 2);
    expect(stoolLiftAt(STOOL_RADIUS + 0.3)).toBeGreaterThan(halfway);
    expect(stoolLiftAt(STOOL_RADIUS + 0.4)).toBeLessThan(halfway);
  });

  it("leaves Pikku on the floor a stride out from it, and anywhere beyond", () => {
    expect([1, 1.5, 40].map((distance) => stoolLiftAt(distance))).toStrictEqual(
      [0, 0, 0]
    );
  });
});
