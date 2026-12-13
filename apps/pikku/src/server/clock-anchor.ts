/**
 * How the server tells the world time. World time is counted on from an
 * anchor: a moment where a real time and a world time were known to match.
 *
 * In production the clock is never sped up and the anchor is zero, so world
 * time is simply real time. The anchor is there for development, where the
 * clock's speed gets changed: the world then carries on from the moment it
 * had reached, instead of leaping ahead or stopping until the real clock
 * catches up.
 *
 * It does not hold a new world to today's date. One begun on a fast clock
 * has nothing stored, so its anchor is zero as well, and its world time is
 * real time multiplied: at 24 times the speed it begins in the year 3336.
 * Nothing on the island goes by the year.
 */
export interface ClockAnchor {
  /** A real time, in milliseconds. */
  realAt: number;
  /** The world time at that moment. */
  worldAt: number;
  /** World milliseconds per real millisecond since then. */
  scale: number;
}

/** The world time at a real time, counted on from the anchor. */
export const readClock = (anchor: ClockAnchor, realNow: number): number =>
  Math.floor(anchor.worldAt + (realNow - anchor.realAt) * anchor.scale);

/**
 * The anchor to use for a clock running at `scale`. The stored one is kept
 * unless the scale has changed, in which case a new one is made that picks up
 * the world time where the old one left it.
 */
export const anchorFor = (
  stored: ClockAnchor | null,
  scale: number,
  realNow: number
): ClockAnchor => {
  if (stored === null) {
    return { realAt: 0, scale, worldAt: 0 };
  }

  if (stored.scale === scale) {
    return stored;
  }

  return { realAt: realNow, scale, worldAt: readClock(stored, realNow) };
};
