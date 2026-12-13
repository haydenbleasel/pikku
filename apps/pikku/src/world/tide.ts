import { DAY_MS, MINUTE } from "./clock.ts";
import { MOON_MONTH_MS, moonAgeAt } from "./moon.ts";
import { hashUnit } from "./random.ts";

/**
 * The tide is a pure function of the time and the world's seed, as the
 * weather is. It follows the moon: the sea is high twice in the time the
 * moon takes to come round to the same place in the sky, which is a little
 * over a day, so each day's tides come about fifty minutes later than the
 * day before's. The tides are biggest at new and full moon, and smallest
 * at the half moons between.
 */

/** From one high water to the next. */
export const TIDE_PERIOD_MS = 1 / (2 * (1 / DAY_MS - 1 / MOON_MONTH_MS));

/** The smallest tides are this share of the biggest. */
export const NEAP_SHARE = 0.6;

/** Keeps when the world's tides fall apart from everything else hashed. */
const TIDE_SALT = 7717;

const TURN = Math.PI * 2;

/** For this share of a tide either side of high or low water, it is slack. */
const SLACK = 1 / 12;

export type TideState = "high" | "falling" | "low" | "rising";

export interface Tide {
  /**
   * How high the sea stands: 1 at the highest of the biggest tides, -1 at
   * the lowest, and 0 halfway.
   */
  level: number;
  state: TideState;
  /** Whether it is one of the big tides, about a new or a full moon. */
  spring: boolean;
}

/** How far through a tide it is: 0 at high water, a half at low. */
const turnAt = (at: number, seed: number): number => {
  const tides = at / TIDE_PERIOD_MS + hashUnit(seed, TIDE_SALT);

  return tides - Math.floor(tides);
};

/** How big the tides are at a moment, as a share of the biggest. */
export const tideReachAt = (at: number): number =>
  NEAP_SHARE +
  (1 - NEAP_SHARE) * ((1 + Math.cos(moonAgeAt(at) * TURN * 2)) / 2);

/** Tides this big a share of the biggest, or bigger, are the big ones. */
const SPRING_FROM = 0.9;

const stateOf = (turn: number): TideState => {
  if (turn < SLACK || turn >= 1 - SLACK) {
    return "high";
  }

  if (Math.abs(turn - 1 / 2) < SLACK) {
    return "low";
  }

  return turn < 1 / 2 ? "falling" : "rising";
};

/** The tide as it is at a moment. */
export const tideAt = (at: number, seed: number): Tide => {
  const turn = turnAt(at, seed);
  const reach = tideReachAt(at);

  return {
    level: reach * Math.cos(turn * TURN),
    spring: reach >= SPRING_FROM,
    state: stateOf(turn),
  };
};

/** How finely the tide is followed to find when it crosses a mark. */
const STEP_MS = MINUTE;

/**
 * How long the sea stays below a level from a moment on, in milliseconds:
 * 0 if it is not below it now. It is found by following the tide, a minute
 * at a time, and no tide stays out for longer than one whole tide.
 */
export const belowFor = (at: number, seed: number, level: number): number => {
  let ahead = 0;

  while (ahead < TIDE_PERIOD_MS && tideAt(at + ahead, seed).level < level) {
    ahead += STEP_MS;
  }

  return ahead;
};
