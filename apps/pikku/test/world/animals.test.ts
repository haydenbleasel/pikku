import { describe, expect, it } from "bun:test";

import {
  ANIMAL_KINDS,
  ANIMAL_PLACES,
  animalsAt,
  isAsleep,
  isSleeper,
} from "../../src/world/animals.ts";
import { HOUR, dayStartOf } from "../../src/world/clock.ts";

/** Noon on some day, and ten at night on it. */
const NOON = dayStartOf(20_000) + 6 * HOUR;
const NIGHT = NOON + 10 * HOUR;

describe("the animals on the island", () => {
  it("has every kind living somewhere, and two lots of all but the fish", () => {
    const living = ANIMAL_PLACES.map((place) => animalsAt(place));

    const lots = ANIMAL_KINDS.map(
      (kind) => living.filter((found) => found === kind).length
    );

    expect(ANIMAL_KINDS).toStrictEqual(["rabbits", "frogs", "birds", "fish"]);
    expect(lots).toStrictEqual([2, 2, 2, 1]);
  });

  it("has the fish at the Cove, the birds by the Cafe and none at the Jetty", () => {
    expect(animalsAt("cove")).toBe("fish");
    expect(animalsAt("cafe")).toBe("birds");
    expect(animalsAt("lookout")).toBe("birds");
    expect(animalsAt("soak")).toBe("frogs");
    expect(animalsAt("jetty")).toBeNull();
  });

  it("knows which of them sleep, and when they are asleep", () => {
    expect(ANIMAL_KINDS.filter(isSleeper)).toStrictEqual(["rabbits", "birds"]);
    expect([
      isAsleep("rabbits", NIGHT),
      isAsleep("rabbits", NOON),
    ]).toStrictEqual([true, false]);
    expect(isAsleep("frogs", NIGHT)).toBeFalsy();
  });
});
