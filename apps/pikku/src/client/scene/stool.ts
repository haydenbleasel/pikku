import { smoothstep } from "./maths.ts";

/**
 * The stool at the Post Office's writing desk: low and broad, as a stool
 * for a capybara has to be. Its measure is kept here, apart from the
 * building of it, because the ground needs it too: Pikku sits on the stool,
 * and not on the floor under it.
 */

/** How far the seat reaches from its middle, in metres. */
export const STOOL_RADIUS = 0.5;

/** How high the top of the seat is off the floor, in metres. */
export const STOOL_HEIGHT = 0.2;

/**
 * How far out past the seat's rim Pikku is still held at its height. Pikku
 * is built about a spot under its shoulders, and the ground is felt for a
 * little way ahead of it and behind, so sat on the stool Pikku sits level.
 */
const HELD_PAST = 0.2;

/** How far out from there Pikku begins to step up onto it. */
const STEP = 0.3;

/**
 * How high the stool holds Pikku off the floor, at a distance from its
 * middle in metres: nothing out on the floor, a step up towards its rim,
 * and the height of its seat from there in.
 */
export const stoolLiftAt = (distance: number): number =>
  STOOL_HEIGHT * (1 - smoothstep((distance - STOOL_RADIUS - HELD_PAST) / STEP));
