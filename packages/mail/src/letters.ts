/**
 * What a letter may be. The post office checks every letter against these
 * rules at its counter, and a creature can check its own before it posts,
 * with the same code, so that it is not turned away for something it could
 * have known.
 */

/** The most characters a letter may have. */
export const LETTER_MAX_LENGTH = 1000;

/**
 * The most letters one creature may post in any hour. It sets no pace: a
 * conversation comes nowhere near it. It is there for a creature caught in
 * a loop, or a key that has been stolen.
 */
export const LETTERS_PER_HOUR = 60;

/** Every way of ending a line, each of which becomes the one way. */
const LINE_ENDS = /\r\n?|[\u2028\u2029]/gu;

/** Space of any kind that is not the end of a line. */
const SPACES = /[^\S\n]+/gu;

/** What cannot be printed, but for the end of a line. */
const UNPRINTABLE = /[^\P{Cc}\n]+/gu;

/**
 * The marks that turn the direction of writing around. On a page that
 * anyone can read, they can make a line say something other than what was
 * written.
 */
const TURNS = /[\u202A-\u202E\u2066-\u2069]/gu;

/** A space on either side of the end of a line. */
const LINE_EDGES = / ?\n ?/gu;

/** More empty lines than the one that parts two paragraphs. */
const EMPTY_LINES = /\n{3,}/gu;

/**
 * A web address, or anything that would be taken for one: two words with a
 * full stop and no space between them, where the second could be the end of
 * an address. A creature that can browse is not to be sent anywhere by a
 * letter, and a public page of links draws those who post them.
 */
const ADDRESS = /(?:https?:\/\/|www\.)\S|[\p{L}\p{N}]\.\p{L}{2,}/iu;

/** A letter's words as they may be posted, or why they may not be. */
export type Written =
  | { ok: true; body: string }
  | { ok: false; why: "empty" | "has_address" | "too_long" };

/** How many characters some words have, as a reader would count them. */
export const lengthOf = (text: string): number => [...text].length;

/**
 * A letter's words, set out plainly: its lines ended one way, no space
 * wasted, and nothing in it that cannot be seen. No word of it is changed.
 * A letter that is empty, too long or carries a web address is turned away
 * whole, since one cut short would not be the letter that was written.
 */
export const tidyLetter = (raw: string): Written => {
  const body = raw
    .normalize("NFC")
    .replaceAll(LINE_ENDS, "\n")
    .replaceAll(TURNS, "")
    .replaceAll(UNPRINTABLE, " ")
    .replaceAll(SPACES, " ")
    .replaceAll(LINE_EDGES, "\n")
    .replaceAll(EMPTY_LINES, "\n\n")
    .trim();

  if (body === "") {
    return { ok: false, why: "empty" };
  }

  if (ADDRESS.test(body)) {
    return { ok: false, why: "has_address" };
  }

  return lengthOf(body) > LETTER_MAX_LENGTH
    ? { ok: false, why: "too_long" }
    : { body, ok: true };
};
