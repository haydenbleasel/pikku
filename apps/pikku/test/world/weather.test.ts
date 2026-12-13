import { describe, expect, it } from "bun:test";

import { DAY_MS, dayPhase } from "../../src/world/clock.ts";
import {
  WEATHER_SLOT_MS,
  nextWeatherChangeAt,
  weatherAt,
} from "../../src/world/weather.ts";

const SEED = 42;
const SLOTS = 600;

describe("weather", () => {
  it("is the same every time for the same seed and moment", () => {
    for (let slot = 0; slot < SLOTS; slot += 1) {
      const at = slot * WEATHER_SLOT_MS + 1;
      expect(weatherAt(at, SEED)).toBe(weatherAt(at, SEED));
    }
  });

  it("holds steady until the next change", () => {
    for (let slot = 0; slot < SLOTS; slot += 1) {
      const start = slot * WEATHER_SLOT_MS;
      const end = nextWeatherChangeAt(start);
      expect(end).toBe(start + WEATHER_SLOT_MS);
      expect(weatherAt(end - 1, SEED)).toBe(weatherAt(start, SEED));
    }
  });

  it("brings every kind of weather sooner or later", () => {
    const seen = new Set<string>();

    for (let slot = 0; slot < SLOTS; slot += 1) {
      seen.add(weatherAt(slot * WEATHER_SLOT_MS, SEED));
    }

    expect([...seen].toSorted()).toStrictEqual([
      "breezy",
      "clear",
      "hot",
      "rain",
    ]);
  });

  it("is never hot after dark", () => {
    const afterDark: string[] = [];

    for (let at = 0; at < 100 * DAY_MS; at += WEATHER_SLOT_MS) {
      if (dayPhase(at) === "night") {
        afterDark.push(weatherAt(at, SEED));
      }
    }

    expect(afterDark.length).toBeGreaterThan(0);
    expect(afterDark).not.toContain("hot");
  });

  it("differs between seeds", () => {
    const differs = Array.from({ length: SLOTS }, (_, slot) => slot).some(
      (slot) =>
        weatherAt(slot * WEATHER_SLOT_MS, 1) !==
        weatherAt(slot * WEATHER_SLOT_MS, 2)
    );

    expect(differs).toBeTruthy();
  });
});
