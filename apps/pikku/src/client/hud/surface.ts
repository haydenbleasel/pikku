/**
 * What everything laid over the island is made of: cream paper, cut out by
 * hand and printed in plum ink. None of the island shows through it, and it
 * is not frosted: blurring what is behind it has to be done again for every
 * frame the island draws.
 *
 * `PAPER` goes with `paper-disc` for a round piece or `paper-slip` for a long
 * one, both of which are in the stylesheet.
 */
export const PAPER = "paper text-ink";

/** A piece of paper that can be pressed. */
export const PRESSED =
  "hover:[--paper-colour:var(--color-paper-bright)] active:translate-y-px";

/** An icon printed on it. */
export const ICON = "shrink-0 stroke-ink stroke-[2.3]";

/**
 * Shown round a button that has been reached by the keyboard: a line of ink
 * with paper either side of it, so that it shows over the sea, the sand and
 * the night alike.
 */
export const FOCUS =
  "rounded-full focus-visible:ring-[6px] focus-visible:ring-paper-bright focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * Where a part of what is laid over the island sits among the rest, for a
 * part with a tip in it. It is under an open panel, as all of them are,
 * until one of its tips is showing. Then it is over the panel, because a
 * tip cannot be drawn over anything the part it is in is under.
 */
export const TIPPED =
  "z-10 has-[.group:hover]:z-30 has-[.group_:focus-visible]:z-30";
