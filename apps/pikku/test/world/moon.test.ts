import { describe, expect, it } from "bun:test";

import { DAY_MS, HOUR } from "../../src/world/clock.ts";
import {
  MOON_MONTH_MS,
  MOON_PHASES,
  moonAgeAt,
  moonAt,
} from "../../src/world/moon.ts";

/** A full moon that is on record: 15 December 2024, at 09:02 UTC. */
const FULL = Date.UTC(2024, 11, 15, 9, 2);

/** The new moon after it: 30 December 2024, at 22:27 UTC. */
const NEW = Date.UTC(2024, 11, 30, 22, 27);

describe("the moon", () => {
  it("keeps the real moon's month, to within a day", () => {
    expect(moonAt(FULL).phase).toBe("full");
    expect(moonAt(FULL).lit).toBeGreaterThan(0.97);
    expect(moonAt(NEW).phase).toBe("new");
    expect(moonAt(NEW).lit).toBeLessThan(0.03);
    expect(Math.abs(moonAgeAt(FULL) - 0.5) * MOON_MONTH_MS).toBeLessThan(
      DAY_MS
    );
  });

  it("is the same at the same moment, whoever asks", () => {
    expect(moonAt(FULL + 5 * HOUR)).toStrictEqual(moonAt(FULL + 5 * HOUR));
  });

  it("goes through its eight phases in order, a month at a time", () => {
    const seen = MOON_PHASES.map(
      (_phase, part) =>
        moonAt(NEW + (part / MOON_PHASES.length) * MOON_MONTH_MS).phase
    );

    expect(seen).toStrictEqual([...MOON_PHASES]);
    expect(moonAt(NEW + MOON_MONTH_MS).phase).toBe("new");
  });

  it("grows until it is full, and then shrinks", () => {
    const week = MOON_MONTH_MS / 4;

    expect(moonAt(NEW + week).waxing).toBeTruthy();
    expect(moonAt(NEW + week).lit).toBeCloseTo(0.5, 1);
    expect(moonAt(NEW + 3 * week).waxing).toBeFalsy();
    expect(moonAt(NEW + 3 * week).lit).toBeCloseTo(0.5, 1);
  });
});
