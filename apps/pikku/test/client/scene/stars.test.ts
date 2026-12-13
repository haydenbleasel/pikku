import { describe, expect, it } from "bun:test";

import { MOON_SEEN, lightAt } from "../../../src/client/scene/light.ts";
import {
  POINTED_FROM,
  RIVER_POLE,
  makeStars,
  showing,
} from "../../../src/client/scene/stars.ts";

const FULL = { lit: 1, waxing: true };
const NEW = { lit: 0, waxing: true };

const stars = makeStars();

/** How far a star is from the middle of the river, as the sine of the angle. */
const offRiver = (towards: readonly [number, number, number]): number =>
  Math.abs(
    towards[0] * RIVER_POLE[0] +
      towards[1] * RIVER_POLE[1] +
      towards[2] * RIVER_POLE[2]
  );

/** How many of the stars show at all with this much of their light. */
const shownWith = (light: number): number =>
  stars.filter((star) => showing(star.bright, light) > 0).length;

describe("the stars", () => {
  it("are the same stars every time", () => {
    expect(makeStars()).toStrictEqual(stars);
    expect(stars).toHaveLength(2800);
  });

  it("are all above the sea, and each a way of length 1", () => {
    const lengths = stars.map((star) => Math.hypot(...star.towards));

    expect(Math.min(...stars.map((star) => star.towards[1]))).toBeGreaterThan(
      0.03
    );
    expect(Math.min(...lengths)).toBeCloseTo(1, 6);
    expect(Math.max(...lengths)).toBeCloseTo(1, 6);
  });

  it("are mostly faint, with one in six bright enough to have points", () => {
    const faint = stars.filter((star) => star.bright < 0.2).length;
    const pointed = stars.filter((star) => star.size >= POINTED_FROM).length;

    expect(faint / stars.length).toBeGreaterThan(0.55);
    expect(pointed / stars.length).toBeGreaterThan(0.12);
    expect(pointed / stars.length).toBeLessThan(0.22);
  });

  it("are gathered into a river across the sky", () => {
    // An even sky would have a fifth of its stars this near to any ring.
    const near = stars.filter((star) => offRiver(star.towards) < 0.2).length;

    expect(near / stars.length).toBeGreaterThan(0.45);
  });

  it("keep the river well clear of the moon", () => {
    expect(offRiver(MOON_SEEN)).toBeGreaterThan(0.85);
  });

  it("come out the brightest first as it gets dark", () => {
    expect(showing(1, 0.1)).toBeGreaterThan(0);
    expect(showing(0.05, 0.1)).toBe(0);
    expect(shownWith(0.2)).toBeLessThan(shownWith(0.5));
    expect(shownWith(0)).toBe(0);
  });

  it("all show under a new moon, and fewer than half under a full one", () => {
    const dark = lightAt(23, "clear", NEW).stars;
    const bright = lightAt(23, "clear", FULL).stars;
    const whole = stars.filter((star) => showing(star.bright, dark) === 1);

    expect(whole).toHaveLength(stars.length);
    expect(shownWith(bright) / stars.length).toBeGreaterThan(0.35);
    expect(shownWith(bright) / stars.length).toBeLessThan(0.5);
  });
});
