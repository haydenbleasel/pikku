import { describe, expect, it } from "bun:test";

import {
  distanceToLine,
  isInside,
  overlap,
  roundedLoop,
} from "../../../src/client/scene/shapes.ts";
import type { Point } from "../../../src/world/map.ts";

/** A square, ten units a side. */
const SQUARE: readonly Point[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

/** The same square with a bay cut into its south side. */
const BAY: readonly Point[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 6, y: 10 },
  { x: 6, y: 4 },
  { x: 4, y: 4 },
  { x: 4, y: 10 },
  { x: 0, y: 10 },
];

/** A smaller square with its first corner at a spot. */
const squareAt = (x: number, y: number, side: number): Point[] => [
  { x, y },
  { x: x + side, y },
  { x: x + side, y: y + side },
  { x, y: y + side },
];

/** Two long strips laid across one another, with no corner of either in the other. */
const ACROSS: readonly Point[] = [
  { x: 0, y: 4 },
  { x: 10, y: 4 },
  { x: 10, y: 6 },
  { x: 0, y: 6 },
];

const DOWN: readonly Point[] = [
  { x: 4, y: 0 },
  { x: 6, y: 0 },
  { x: 6, y: 10 },
  { x: 4, y: 10 },
];

/** Along the top of the square, then down its east side. */
const LINE: readonly Point[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
];

describe("a rounded loop", () => {
  it("is drawn in ten straight pieces to a corner", () => {
    expect(roundedLoop(SQUARE)).toHaveLength(40);
    expect(roundedLoop(BAY)).toHaveLength(80);
    expect(roundedLoop([])).toStrictEqual([]);
  });

  it("sets out for each corner from halfway along the side before it", () => {
    const loop = roundedLoop(SQUARE);

    expect(loop[0]).toStrictEqual({ x: 0, y: 5 });
    expect(loop[10]).toStrictEqual({ x: 5, y: 0 });
    expect(loop[20]).toStrictEqual({ x: 10, y: 5 });
    expect(loop[30]).toStrictEqual({ x: 5, y: 10 });
  });

  it("cuts every corner off, and never strays outside them", () => {
    const loop = roundedLoop(SQUARE);

    const nearestToACorner = Math.min(
      ...loop.flatMap((point) =>
        SQUARE.map((corner) =>
          Math.hypot(point.x - corner.x, point.y - corner.y)
        )
      )
    );

    const strays = loop.filter(
      (point) =>
        Math.min(point.x, point.y) < 0 || Math.max(point.x, point.y) > 10
    );

    expect(nearestToACorner).toBeCloseTo(Math.hypot(1.25, 1.25), 10);
    expect(strays).toStrictEqual([]);
  });

  it("is smooth: no piece of it is much longer than the next", () => {
    const loop = roundedLoop(SQUARE);

    const pieces = loop.map((point, index) => {
      const before = loop.at(index - 1) ?? point;

      return Math.hypot(point.x - before.x, point.y - before.y);
    });

    expect(Math.max(...pieces)).toBeLessThan(1);
    expect(Math.min(...pieces)).toBeGreaterThan(0.5);
  });
});

describe("a closed loop", () => {
  it("holds what is within it, and nothing that is beyond it", () => {
    expect(isInside(SQUARE, { x: 5, y: 5 })).toBeTruthy();
    expect(isInside(SQUARE, { x: 15, y: 5 })).toBeFalsy();
    expect(isInside(SQUARE, { x: -1, y: 5 })).toBeFalsy();
    expect(isInside(SQUARE, { x: 5, y: -1 })).toBeFalsy();
    expect(isInside(SQUARE, { x: 5, y: 11 })).toBeFalsy();
  });

  it("leaves out what sits in a bay cut into it", () => {
    expect(isInside(BAY, { x: 5, y: 8 })).toBeFalsy();
    expect(isInside(BAY, { x: 2, y: 8 })).toBeTruthy();
    expect(isInside(BAY, { x: 8, y: 8 })).toBeTruthy();
    expect(isInside(BAY, { x: 5, y: 2 })).toBeTruthy();
  });

  it("holds nothing when it has no points to it", () => {
    expect(isInside([], { x: 0, y: 0 })).toBeFalsy();
  });
});

describe("how far a point is from a line", () => {
  it("is measured to the nearest part of the line", () => {
    expect(distanceToLine(LINE, { x: 5, y: 3 })).toBe(3);
    expect(distanceToLine(LINE, { x: 12, y: 5 })).toBe(2);
    expect(distanceToLine(LINE, { x: 10, y: 0 })).toBe(0);
  });

  it("is measured to the line's end from out past it", () => {
    expect(distanceToLine(LINE, { x: -3, y: -4 })).toBe(5);
    expect(distanceToLine(LINE, { x: 13, y: 14 })).toBe(5);
  });

  it("counts the side that joins the ends only when the line is closed", () => {
    const point = { x: 4, y: 6 };

    expect(distanceToLine(LINE, point)).toBe(6);
    expect(distanceToLine(LINE, point, true)).toBeCloseTo(Math.SQRT2, 10);
  });

  it("is measured to the spot where a line stays where it is", () => {
    const still = [
      { x: 1, y: 1 },
      { x: 1, y: 1 },
    ];

    expect(distanceToLine(still, { x: 4, y: 5 })).toBe(5);
    expect(distanceToLine(still, { x: 1, y: 1 })).toBe(0);
  });

  it("has no end when there is no line to measure to", () => {
    expect(distanceToLine([], { x: 4, y: 5 })).toBe(Infinity);
    expect(distanceToLine([{ x: 1, y: 1 }], { x: 4, y: 5 })).toBe(Infinity);
  });
});

describe("two loops", () => {
  it("lie over one another where their sides cross", () => {
    expect(overlap(SQUARE, squareAt(8, 8, 4))).toBe(true);
    expect(overlap(squareAt(8, 8, 4), SQUARE)).toBe(true);
    expect(overlap(ACROSS, DOWN)).toBe(true);
  });

  it("lie over one another where one is wholly inside the other", () => {
    expect(overlap(SQUARE, squareAt(3, 3, 4))).toBe(true);
    expect(overlap(squareAt(3, 3, 4), SQUARE)).toBe(true);
  });

  it("do not where they lie apart, however near", () => {
    expect(overlap(SQUARE, squareAt(10.5, 0, 4))).toBe(false);
    expect(overlap(squareAt(10.5, 0, 4), SQUARE)).toBe(false);
    // Inside the square's corners, but in the bay cut out of it.
    expect(overlap(BAY, squareAt(4.5, 6, 1))).toBe(false);
  });

  it("do not where either has no points at all", () => {
    expect(overlap([], SQUARE)).toBe(false);
    expect(overlap(SQUARE, [])).toBe(false);
  });
});
