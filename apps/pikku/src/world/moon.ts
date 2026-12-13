import { DAY_MS } from "./clock.ts";

/**
 * The moon is a pure function of the time, as the weather is, so nothing has
 * to be stored or ticked. It keeps the real moon's month, counted on from a
 * new moon that is on record, so the moon over the island is as near as
 * makes no difference the one over anyone watching it.
 */

/** From one new moon to the next, as it averages out. */
export const MOON_MONTH_MS = 29.530588853 * DAY_MS;

/** A new moon that is on record: 6 January 2000, at 18:14 UTC. */
const NEW_MOON_AT = Date.UTC(2000, 0, 6, 18, 14);

/** The moon's month in eight parts, from one new moon round to the next. */
export const MOON_PHASES = [
  "new",
  "waxing crescent",
  "first quarter",
  "waxing gibbous",
  "full",
  "waning gibbous",
  "last quarter",
  "waning crescent",
] as const;

export type MoonPhase = (typeof MOON_PHASES)[number];

export interface Moon {
  /** How far through its month it is: 0 at new, a half at full. */
  age: number;
  /** How much of its face is lit, from 0 to 1. */
  lit: number;
  /** Whether it is growing towards full. */
  waxing: boolean;
  phase: MoonPhase;
}

const HALF = 0.5;
const TURN = Math.PI * 2;

/** How far through its month the moon is at a moment, from 0 up to 1. */
export const moonAgeAt = (at: number): number => {
  const months = (at - NEW_MOON_AT) / MOON_MONTH_MS;

  return months - Math.floor(months);
};

/** The moon as it is at a moment. */
export const moonAt = (at: number): Moon => {
  const age = moonAgeAt(at);
  const part = Math.floor(age * MOON_PHASES.length + HALF) % MOON_PHASES.length;

  return {
    age,
    lit: (1 - Math.cos(age * TURN)) / 2,
    phase: MOON_PHASES[part] ?? "new",
    waxing: age < HALF,
  };
};
