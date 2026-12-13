import { describe, expect, it } from "bun:test";

import { ANIMAL_PLACES, animalsAt, isAsleep } from "../../src/world/animals.ts";
import { MINUTE, dayPhase, dayStartOf } from "../../src/world/clock.ts";
import { areLampsComingOn, isDark } from "../../src/world/daylight.ts";
import type { PlaceId } from "../../src/world/map.ts";
import { moonAt } from "../../src/world/moon.ts";
import type { Occasion, When } from "../../src/world/sights.ts";
import {
  SIGHT_EVERY_MS,
  WHENS,
  occasionsAt,
  sightOf,
  sightsAt,
} from "../../src/world/sights.ts";
import { tideAt } from "../../src/world/tide.ts";
import { weatherAt } from "../../src/world/weather.ts";

const SEED = 7;

/**
 * Every moment a lot could be watched at if it were watched as often as it
 * will sit for it, for four months from a morning on: each one is in the
 * turn after the last.
 */
const TURNS = Array.from(
  { length: 32 * 120 },
  (_, turn) => dayStartOf(20_000) + turn * SIGHT_EVERY_MS
);

/** Everything written for the animals at a place. */
const written = (place: PlaceId): string[] =>
  WHENS.flatMap((when) => sightsAt(place, when));

/** What a lot was seen doing at each of those moments, in order. */
const shown = (place: PlaceId): (string | null)[] =>
  TURNS.map((at) => sightOf(place, at, SEED));

/** Which of the times a thing was written for, if it was written at all. */
const whenOf = (place: PlaceId, sight: string | null): When | undefined =>
  WHENS.find((when) => sightsAt(place, when).includes(sight ?? ""));

/** The times a watch of a lot may be told as, at a moment. */
const fitting = (place: PlaceId, at: number): (When | undefined)[] =>
  isAsleep(animalsAt(place) ?? "frogs", at)
    ? ["asleep"]
    : ["up", ...occasionsAt(at, SEED)];

/** The parts of a tide, each of which the fish have things written for. */
const TIDES: readonly When[] = ["high", "falling", "low", "rising"];

/** Whether a moment is said to be one of the times. */
const isSaid = (at: number, occasion: Occasion): boolean =>
  occasionsAt(at, SEED).includes(occasion);

describe("what the animals are seen getting up to", () => {
  it("tells nothing where nobody lives", () => {
    expect(sightOf("jetty", TURNS[0] ?? 0, SEED)).toBeNull();
    expect(written("jetty")).toStrictEqual([]);
  });

  it("tells the same visit the same way every time, and each world its own way", () => {
    const [at = 0] = TURNS;
    const first = sightOf("hollow", at, SEED);

    const elsewhere = TURNS.filter(
      (turn) =>
        sightOf("hollow", turn, SEED + 1) !== sightOf("hollow", turn, SEED)
    );

    expect(first).toMatch(/^\S.+\.$/u);
    expect(sightOf("hollow", at, SEED)).toBe(first);
    expect(elsewhere.length).toBeGreaterThan(TURNS.length / 2);
  });

  it("has a good deal written for every lot, each thing once and as a sentence", () => {
    for (const place of ANIMAL_PLACES) {
      const all = written(place);

      expect(all.length).toBeGreaterThan(40);
      expect(new Set(all).size).toBe(all.length);
      expect(all.filter((one) => !/^[A-Z].+\.$/u.test(one))).toStrictEqual([]);
    }
  });

  it("has every lot seen doing everything written for it, sooner or later", () => {
    for (const place of ANIMAL_PLACES) {
      const seen = new Set(shown(place));

      expect([...seen].toSorted()).toStrictEqual(written(place).toSorted());
    }
  });

  it("never has a lot seen doing the same thing at watches close together", () => {
    for (const place of ANIMAL_PLACES) {
      const sights = shown(place);

      const again = sights.filter(
        (sight, turn) =>
          sight === sights[turn - 1] || sight === sights[turn - 2]
      );

      expect(again).toStrictEqual([]);
    }
  });

  it("goes a long way round before what a lot does at any time comes again", () => {
    for (const place of ANIMAL_PLACES) {
      const sights = shown(place);
      const anyTime = sightsAt(place, "up");

      const soon = sights.filter(
        (sight, turn) =>
          anyTime.includes(sight ?? "") &&
          sights
            .slice(Math.max(0, turn - anyTime.length + 1), turn)
            .includes(sight)
      );

      expect(anyTime.length).toBeGreaterThan(16);
      expect(soon).toStrictEqual([]);
    }
  });

  it("tells each thing only at a time it was written for", () => {
    for (const place of ANIMAL_PLACES) {
      const sights = shown(place);

      const amiss = TURNS.filter(
        (at, turn) =>
          !fitting(place, at).includes(whenOf(place, sights[turn] ?? null))
      );

      expect(amiss).toStrictEqual([]);
    }
  });

  it("has the ones that sleep seen asleep by night, and the rest still up", () => {
    const night = TURNS.filter((at) => isAsleep("rabbits", at));

    const tellsOf = (place: PlaceId): Set<When | undefined> =>
      new Set(night.map((at) => whenOf(place, sightOf(place, at, SEED))));

    expect(night.length).toBeGreaterThan(1000);
    expect([...tellsOf("shed")]).toStrictEqual(["asleep"]);
    expect([...tellsOf("cafe")]).toStrictEqual(["asleep"]);
    expect(tellsOf("soak").has("asleep")).toBeFalsy();
    expect(tellsOf("soak").has("dark")).toBeTruthy();
  });

  it("tells of the moment about half the time, where the moment has things of its own", () => {
    const sights = shown("cove");

    const ofTheMoment = sights.filter(
      (sight) => whenOf("cove", sight) !== "up"
    );

    const tides = new Set(sights.map((sight) => whenOf("cove", sight)));

    expect(ofTheMoment.length / sights.length).toBeGreaterThan(0.45);
    expect(ofTheMoment.length / sights.length).toBeLessThan(0.55);
    expect(TIDES.filter((tide) => !tides.has(tide))).toStrictEqual([]);
  });

  it("cuts time into turns as long as a watch and the shyness after it", () => {
    expect(SIGHT_EVERY_MS).toBe(45 * MINUTE);
  });
});

describe("the times that have things of their own", () => {
  it("names the weather, when it is not clear", () => {
    const amiss = TURNS.filter((at) => {
      const weather = weatherAt(at, SEED);

      const said = (["rain", "hot", "breezy"] as const).filter((one) =>
        isSaid(at, one)
      );

      return weather === "clear"
        ? said.length > 0
        : said.length !== 1 || said[0] !== weather;
    });

    expect(amiss).toStrictEqual([]);
  });

  it("names the end of the day it is, or the dark", () => {
    const early = TURNS.filter((at) => isSaid(at, "early"));

    expect(early.length).toBeGreaterThan(0);
    expect(
      early.filter((at) => dayPhase(at) !== "dawn" || isDark(at))
    ).toStrictEqual([]);
    expect(
      TURNS.filter((at) => isSaid(at, "late") !== areLampsComingOn(at))
    ).toStrictEqual([]);
    expect(
      TURNS.filter((at) => isSaid(at, "dark") !== isDark(at))
    ).toStrictEqual([]);
    expect(
      TURNS.filter(
        (at) => dayPhase(at) === "dawn" && !isDark(at) && !isSaid(at, "early")
      )
    ).toStrictEqual([]);
  });

  it("calls a night a bright one when most of the moon is lit and no rain hides it", () => {
    const bright = TURNS.filter((at) => isSaid(at, "moonlit"));
    const dim = TURNS.filter((at) => isDark(at) && !isSaid(at, "moonlit"));

    expect(bright.length).toBeGreaterThan(0);
    expect(
      bright.filter(
        (at) =>
          !isDark(at) || weatherAt(at, SEED) === "rain" || moonAt(at).lit < 0.6
      )
    ).toStrictEqual([]);
    expect(
      dim.filter(
        (at) => weatherAt(at, SEED) !== "rain" && moonAt(at).lit >= 0.6
      )
    ).toStrictEqual([]);
  });

  it("always names the tide", () => {
    expect(
      TURNS.filter((at) => !isSaid(at, tideAt(at, SEED).state))
    ).toStrictEqual([]);
  });
});
