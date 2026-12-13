/** Small sums the scene uses everywhere. */

export const TAU = Math.PI * 2;

export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

/** Eases from 0 to 1 as `value` goes from 0 to 1, slow at both ends. */
export const smoothstep = (value: number): number => {
  const t = clamp(value, 0, 1);

  return t * t * (3 - 2 * t);
};

/** A number part of the way from one to another: 0 is `from`, 1 is `to`. */
export const mix = (from: number, to: number, amount: number): number =>
  from + (to - from) * amount;

/** The shortest turn from one angle to another, between -π and π. */
export const turnBetween = (from: number, to: number): number => {
  const turn = (to - from) % TAU;

  if (turn > Math.PI) {
    return turn - TAU;
  }

  return turn < -Math.PI ? turn + TAU : turn;
};

/**
 * How much of the way to close in one frame, so that a value chasing another
 * gets there just as quickly whatever the frame rate. `rate` is how much of
 * the gap closes each second, more or less.
 */
export const approach = (rate: number, seconds: number): number =>
  1 - Math.exp(-rate * seconds);

/**
 * How long a time sent to the graphics card runs before it begins again, in
 * seconds: twelve hours. A card keeps a number in 32 bits, so a time that
 * only ever grew would be kept more and more coarsely, and what moves by it
 * would move in steps: sixty-fourths of a second on a page left open for a
 * day and a half, and eighths after twelve days. Under twelve hours it is
 * never kept more coarsely than to a 256th of a second. What moves by it
 * begins its round again when the time does, which is one small jump twice
 * a day on a page that is left open.
 */
export const CARD_TIME_SECONDS = 43_200;

/** A time for the graphics card: the scene's own, begun again now and then. */
export const cardTime = (seconds: number): number =>
  seconds % CARD_TIME_SECONDS;
