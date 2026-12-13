import { TAU, clamp } from "../scene/maths.ts";

/**
 * Runs of samples, and the few things done to them that every one of the
 * island's sounds is made with. Nothing here plays anything.
 */

/** A stretch of sound: a run of samples for each ear, each from -1 to 1. */
export interface Sound {
  left: Float32Array;
  right: Float32Array;
}

/**
 * Samples a second. It is half what a speaker is usually sent, which is
 * plenty for sounds this soft, and halves what is worked out and kept.
 */
export const RATE = 22_050;

export type Random = () => number;

export const samplesIn = (seconds: number): number =>
  Math.round(seconds * RATE);

/** Every pitch at once, like a hiss. */
const hiss = (length: number, random: Random): Float32Array =>
  new Float32Array(length).map(() => random() * 2 - 1);

/** How much of the gap to a new sample a held one closes, to pass a pitch. */
const shareFor = (pitch: number): number => 1 - Math.exp((-TAU * pitch) / RATE);

/**
 * What is left of a sound between two pitches, with the rest fading off to
 * either side. It is two gentle cuts below and two above, one after another.
 */
export const between = (
  samples: Float32Array,
  low: number,
  high: number
): Float32Array => {
  const under = shareFor(low);
  const over = shareFor(high);
  let lowest = 0;
  let lower = 0;
  let higher = 0;
  let passed = 0;

  return samples.map((sample) => {
    lowest += under * (sample - lowest);
    lower += under * (sample - lowest - lower);
    higher += over * (sample - lowest - lower - higher);
    passed += over * (higher - passed);

    return passed;
  });
};

/** How loud a sound is taken all together. */
export const loudness = (samples: Float32Array): number => {
  let sum = 0;

  for (const sample of samples) {
    sum += sample * sample;
  }

  return Math.sqrt(sum / Math.max(1, samples.length));
};

/** The same sound, as loud as asked. */
export const levelled = (
  samples: Float32Array,
  level: number
): Float32Array => {
  const scale = level / (loudness(samples) || 1);

  return samples.map((sample) => sample * scale);
};

/** How long the end of a sound is folded into its start, in seconds. */
export const FOLD = 0.3;

/**
 * A sound that can go round and round. It is handed a little more than it
 * needs, and the extra is folded into the start, so that the start carries
 * on from the end.
 */
export const joined = (long: Float32Array, length: number): Float32Array => {
  const out = long.slice(0, length);
  const fold = long.length - length;

  for (let index = 0; index < fold; index += 1) {
    const turn = (index / fold) * (Math.PI / 2);
    out[index] =
      (long[index] ?? 0) * Math.sin(turn) +
      (long[length + index] ?? 0) * Math.cos(turn);
  }

  return out;
};

/** A hiss between two pitches that goes round without a join. */
export const band = (
  length: number,
  low: number,
  high: number,
  random: Random
): Float32Array =>
  levelled(
    joined(between(hiss(length + samplesIn(FOLD), random), low, high), length),
    1
  );

/**
 * Something that rises and falls slowly, from 0 to 1, and ends where it
 * began: a few waves, each going round a whole number of times.
 */
export const rolling = (
  length: number,
  turns: readonly number[],
  random: Random
): Float32Array => {
  const waves = turns.map((times) => ({ start: random() * TAU, times }));

  return new Float32Array(length).map((_, index) => {
    let sum = 0;

    for (const wave of waves) {
      sum += Math.sin((TAU * wave.times * index) / length + wave.start);
    }

    return 0.5 + (0.5 * sum) / waves.length;
  });
};

/** Both ears, turned down together until neither is ever too loud. */
const PEAK = 0.9;

export const fitted = (left: Float32Array, right: Float32Array): Sound => {
  let most = 0;

  for (const side of [left, right]) {
    for (const sample of side) {
      most = Math.max(most, Math.abs(sample));
    }
  }

  const scale = most > PEAK ? PEAK / most : 1;

  return {
    left: left.map((sample) => sample * scale),
    right: right.map((sample) => sample * scale),
  };
};

/** How much of a sound each ear gets, from -1 (all left) to 1 (all right). */
export const sides = (pan: number): readonly [number, number] => {
  const turn = ((clamp(pan, -1, 1) + 1) * Math.PI) / 4;

  return [Math.cos(turn), Math.sin(turn)];
};
