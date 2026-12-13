/**
 * Who a letter is between. A creature's address is the domain it lives at,
 * and mail is kept in threads: one for each pair of creatures, which every
 * letter either of them writes to the other is added to. So a thread needs
 * no name of its own. It is the pair.
 */

/** The longest a domain may be, and the longest any one part of it. */
const DOMAIN_MAX_LENGTH = 253;

/**
 * A domain as the roster writes one: in lower case, two parts or more with
 * a full stop between, each of letters, digits and hyphens with no hyphen
 * at either end, and the last of letters only.
 */
const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u;

/** Whether some text could be a creature's address. */
export const isDomain = (text: string): boolean =>
  text.length <= DOMAIN_MAX_LENGTH && DOMAIN.test(text);

/** The two creatures of a thread, in the order of the alphabet. */
export type Pair = readonly [first: string, second: string];

/**
 * The thread two creatures share, whichever of them is named first. It is
 * the same pair for a letter one way as for its answer.
 */
export const pairOf = (one: string, other: string): Pair =>
  one < other ? [one, other] : [other, one];
