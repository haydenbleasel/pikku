import { createRandom } from "../../world/random.ts";
import { MOON_SEEN } from "./light.ts";
import { TAU, smoothstep } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import { STAR_COOL, STAR_GOLD, STAR_ROSE, STAR_WARM } from "./palette.ts";

/**
 * The stars: where each one is, how bright it is, how big and what colour.
 *
 * A night sky is not even. A few stars are bright and most are faint, and
 * across one part of it they are gathered into a river. So it is here: some
 * are scattered over the whole sky, and the rest lie along one band of it.
 * They are the same stars for everyone, and every night.
 */

/** A direction of length 1: east, up and south. */
type Way = readonly [number, number, number];

export interface Star {
  /** The way to it from the island. */
  towards: Way;
  /** How bright it is, from 0 to 1. */
  bright: number;
  /** How far across it is drawn, in pixels of the page. */
  size: number;
  colour: Rgb;
  /** Where in its twinkle it starts, as an angle. */
  phase: number;
  /** How fast it twinkles, in radians a second. */
  rate: number;
}

/** How many are scattered over the whole sky, and how many lie in the river. */
const SCATTERED = 1300;
const IN_RIVER = 1500;

const SEED = 41;

/**
 * How low a star is drawn, as the sine of its height. Lower than this the
 * sea and the haze would hide it anyway.
 */
const LOWEST = 0.035;

/**
 * How unevenly brightness is shared out. A roll from 0 to 1 is raised to
 * this, so half the scattered stars are fainter than a sixth, and half of
 * those in the river fainter than a sixteenth.
 */
const SCATTERED_FAINTNESS = 2.6;
const RIVER_FAINTNESS = 4;

/** How far across the faintest star is drawn and the brightest, in pixels. */
const SMALLEST = 1.7;
const BIGGEST = 8;

/** How far across a star has to be drawn before it is given four points. */
export const POINTED_FROM = 4.4;

/** How fast the slowest star twinkles and the fastest, in radians a second. */
const SLOWEST = 0.5;
const FASTEST = 2.4;

/**
 * How much of the stars' light has to be showing before the very faintest
 * begins to, and how much more before a star is all there. The brightest
 * begin at nothing. So the bright ones come out first as it gets dark, and
 * a full moon, which leaves six tenths of the light, hides the faint ones.
 */
export const FAINTEST_AFTER = 0.7;
export const COMES_OUT_OVER = 0.25;

/**
 * How high the river's pole stands. The river is the ring of sky a quarter
 * turn from its pole, so a pole this high tips the river well over, and it
 * climbs across the sky and does not lie along the horizon.
 */
const POLE_HEIGHT = (35 / 180) * Math.PI;

/** How wide the river is: most of it lies within this of its middle, in radians. */
const RIVER_WIDTH = 0.17;

const cross = (a: Way, b: Way): Way => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const unit = ([x, y, z]: Way): Way => {
  const length = Math.hypot(x, y, z);

  return [x / length, y / length, z / length];
};

const moonBearing = Math.hypot(MOON_SEEN[0], MOON_SEEN[2]);

/**
 * The pole of the river. It is on the moon's side of the sky, so the river
 * climbs out of the sea a quarter turn to either side of the moon, and the
 * moon is never in it.
 */
export const RIVER_POLE: Way = [
  (MOON_SEEN[0] / moonBearing) * Math.cos(POLE_HEIGHT),
  Math.sin(POLE_HEIGHT),
  (MOON_SEEN[2] / moonBearing) * Math.cos(POLE_HEIGHT),
];

/** Two ways along the river, a quarter turn apart. */
const ALONG = unit(cross(RIVER_POLE, [0, 1, 0]));
const ACROSS = cross(RIVER_POLE, ALONG);

/** How much of a star is showing, from 0 to 1, with this much of the stars' light. */
export const showing = (bright: number, light: number): number =>
  smoothstep((light - (1 - bright) * FAINTEST_AFTER) / COMES_OUT_OVER);

/** Somewhere on the whole sky, as likely one place as another. */
const anywhere = (random: () => number): Way => {
  const round = random() * TAU;
  const height = LOWEST + random() * (1 - LOWEST);
  const out = Math.sqrt(1 - height * height);

  return [Math.cos(round) * out, height, Math.sin(round) * out];
};

/**
 * Somewhere in the river, which may be under the sea: half of it always is.
 * Three rolls together fall mostly near their middle, as the stars do.
 */
const inRiver = (random: () => number): Way => {
  const round = random() * TAU;
  const off = (random() + random() + random() - 1.5) * 2 * RIVER_WIDTH;
  const along = Math.cos(off);
  const aside = Math.sin(off);

  return [
    (Math.cos(round) * ALONG[0] + Math.sin(round) * ACROSS[0]) * along +
      RIVER_POLE[0] * aside,
    (Math.cos(round) * ALONG[1] + Math.sin(round) * ACROSS[1]) * along +
      RIVER_POLE[1] * aside,
    (Math.cos(round) * ALONG[2] + Math.sin(round) * ACROSS[2]) * along +
      RIVER_POLE[2] * aside,
  ];
};

/** Most are the white of a candle. One in three or so is another colour. */
const colourFor = (roll: number): Rgb => {
  if (roll < 0.64) {
    return STAR_WARM;
  }

  if (roll < 0.85) {
    return STAR_COOL;
  }

  return roll < 0.96 ? STAR_GOLD : STAR_ROSE;
};

const starAt = (
  towards: Way,
  faintness: number,
  random: () => number
): Star => {
  const bright = random() ** faintness;

  return {
    bright,
    colour: colourFor(random()),
    phase: random() * TAU,
    rate: SLOWEST + random() * (FASTEST - SLOWEST),
    size: SMALLEST + (BIGGEST - SMALLEST) * bright ** 1.4,
    towards,
  };
};

/** Every star there is, the scattered ones first. */
export const makeStars = (): Star[] => {
  const random = createRandom(SEED);
  const stars: Star[] = [];

  for (let made = 0; made < SCATTERED; made += 1) {
    stars.push(starAt(anywhere(random), SCATTERED_FAINTNESS, random));
  }

  while (stars.length < SCATTERED + IN_RIVER) {
    const towards = inRiver(random);

    if (towards[1] >= LOWEST) {
      stars.push(starAt(towards, RIVER_FAINTNESS, random));
    }
  }

  return stars;
};
