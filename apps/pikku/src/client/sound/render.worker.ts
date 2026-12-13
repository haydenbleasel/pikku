import { renderBed, renderPop } from "./beds.ts";
import { BEDS } from "./mix.ts";
import type { Bed } from "./mix.ts";
import { RATE } from "./samples.ts";
import type { Sound } from "./samples.ts";

/**
 * Works the island's sounds out away from the page, which would stop
 * drawing for as long as it took, and hands each over as it is done. The
 * pops come first, as they are wanted soonest and take no time.
 */

/** One sound, worked out and ready to play. */
export interface Rendered extends Sound {
  name: Bed | "open" | "shut";
  /** Samples a second. */
  rate: number;
  /** Whether this is the last there is. */
  last: boolean;
}

const send = (name: Rendered["name"], sound: Sound, last = false): void => {
  const rendered: Rendered = { ...sound, last, name, rate: RATE };
  globalThis.postMessage(rendered, {
    transfer: [sound.left.buffer, sound.right.buffer],
  });
};

send("open", renderPop(true));

send("shut", renderPop(false));

for (const [index, bed] of BEDS.entries()) {
  send(bed, renderBed(bed), index === BEDS.length - 1);
}
