import { hashUnit } from "../../world/random.ts";
import { mix, smoothstep } from "./maths.ts";

/**
 * Smooth, patchy unevenness, the same every time for the same place. It is
 * what decides where the grass grows thick and where the stone shows, so
 * that nothing on the island is spread evenly.
 */

const cornerAt = (column: number, row: number, seed: number): number =>
  hashUnit(column * 7919 + seed * 104_729, row);

/** A value from 0 to 1 that changes smoothly, about once for each 1 moved. */
export const noise = (x: number, y: number, seed: number): number => {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const across = smoothstep(x - column);
  const down = smoothstep(y - row);

  return mix(
    mix(cornerAt(column, row, seed), cornerAt(column + 1, row, seed), across),
    mix(
      cornerAt(column, row + 1, seed),
      cornerAt(column + 1, row + 1, seed),
      across
    ),
    down
  );
};

/** The same, with finer unevenness laid over the coarse. */
export const patchy = (x: number, y: number, seed: number): number =>
  noise(x, y, seed) * 0.62 +
  noise(x * 2.3, y * 2.3, seed + 1) * 0.26 +
  noise(x * 5.1, y * 5.1, seed + 2) * 0.12;
