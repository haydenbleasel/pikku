import { HOUR, dayPhase } from "./clock.ts";
import { hashUnit } from "./random.ts";

/**
 * Weather is a pure function of the time and the world's seed, so nothing has
 * to be stored or ticked. It holds for two hours, then may change.
 */

export type Weather = "clear" | "breezy" | "rain" | "hot";

export const WEATHER_SLOT_MS = 2 * HOUR;

/** The chance of each kind of weather, in the order they are tried. */
const CHANCES: readonly (readonly [Weather, number])[] = [
  ["rain", 0.16],
  ["hot", 0.16],
  ["breezy", 0.22],
];

const HALF = 0.5;

const slotIndex = (at: number): number => Math.floor(at / WEATHER_SLOT_MS);

export const weatherAt = (at: number, seed: number): Weather => {
  const roll = hashUnit(seed, slotIndex(at));
  let threshold = 0;

  for (const [weather, chance] of CHANCES) {
    threshold += chance;

    if (roll < threshold) {
      // It only gets hot while the sun is high. Judging that at the middle
      // of the slot keeps the weather the same for the whole slot.
      const middle = (slotIndex(at) + HALF) * WEATHER_SLOT_MS;
      const phase = dayPhase(middle);
      const sunIsHigh = phase === "midday" || phase === "afternoon";

      return weather === "hot" && !sunIsHigh ? "clear" : weather;
    }
  }

  return "clear";
};

/** The next moment the weather could change after `at`. */
export const nextWeatherChangeAt = (at: number): number =>
  (slotIndex(at) + 1) * WEATHER_SLOT_MS;
