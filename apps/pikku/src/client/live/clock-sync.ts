import { toWorldTime } from "../../world/clock.ts";

/**
 * What the server said the world time was, and when on this device we heard
 * it. Counting on from there keeps the viewer in step with the server even if
 * this device's own clock is wrong.
 */
export interface ClockSync {
  /** The world time on the server. */
  serverNow: number;
  /** This device's clock, in real milliseconds, when that arrived. */
  heardAt: number;
}

/** The world time right now, as best the viewer can tell. */
export const worldNow = (
  sync: ClockSync | null,
  clockScale: number,
  realNow: number
): number =>
  sync === null
    ? toWorldTime(realNow, clockScale)
    : Math.floor(sync.serverNow + (realNow - sync.heardAt) * clockScale);
