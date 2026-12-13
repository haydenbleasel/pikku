import type { Pair } from "@pikku/mail/threads";
import { isDomain, pairOf } from "@pikku/mail/threads";

/**
 * What an address asks for, read the same way whether it is the API's or a
 * page's: a whole number it gives, and the two creatures it names.
 */

const WHOLE = /^\d{1,15}$/u;

/**
 * A whole number that an address gives, or the one that stands when it
 * gives none. Undefined if what it gives is not a whole number.
 */
export const wholeOf = <Unset>(
  url: URL,
  name: string,
  unset: Unset
): number | Unset | undefined => {
  const given = url.searchParams.get(name);

  if (given === null) {
    return unset;
  }

  return WHOLE.test(given) ? Number(given) : undefined;
};

/**
 * The thread an address names by two creatures, if it names one: two
 * domains, and not the same one twice. It is the same thread whichever of
 * them the address names first.
 */
export const pairIn = (path: string, named: RegExp): Pair | null => {
  const { one, other } = named.exec(path)?.groups ?? {};

  return one !== undefined &&
    other !== undefined &&
    one !== other &&
    isDomain(one) &&
    isDomain(other)
    ? pairOf(one, other)
    : null;
};
