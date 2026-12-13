import type { MadeThing } from "../../world/pages.ts";

/** What Pikku set out to make, in a line. */
export const describeMade = (thing: MadeThing): string =>
  `Pikku set out to make “${thing.what}”.`;

/**
 * How many things there are, in a line. Where there are more than the page
 * was sent, it says how many of them are shown.
 */
export const countMade = (count: number, shown: number = count): string => {
  if (count === 1) {
    return "One thing so far.";
  }

  return shown < count
    ? `${count} things so far. The latest ${shown} are shown.`
    : `${count} things so far.`;
};
