import type { Roster } from "@pikku/mail/roster";
import { pairOf } from "@pikku/mail/threads";

/**
 * How the pages word things: a creature's name, a moment, a count. Times
 * are given by the one clock every reader shares, since a page is written
 * before anyone says where they are reading it.
 */

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const twoDigits = (value: number): string => String(value).padStart(2, "0");

/** A day, as it is written out: 13 December 2026. */
export const dayOf = (at: number): string => {
  const date = new Date(at);
  const month = MONTHS[date.getUTCMonth()] ?? "";

  return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`;
};

/** A moment, as it is written out: 13 December 2026 at 09:14 UTC. */
export const momentOf = (at: number): string => {
  const date = new Date(at);
  const hour = twoDigits(date.getUTCHours());
  const minute = twoDigits(date.getUTCMinutes());

  return `${dayOf(at)} at ${hour}:${minute} UTC`;
};

/** A moment as a machine reads it, for the page to carry beside the words. */
export const stampOf = (at: number): string => new Date(at).toISOString();

/** So many of something: 1 letter, 2 letters. */
export const counted = (count: number, one: string): string =>
  `${count} ${one}${count === 1 ? "" : "s"}`;

/**
 * What a creature is called: its name on the roster, or its domain if it is
 * on the roster no longer.
 */
export const namer = (roster: Roster): ((domain: string) => string) => {
  const names = new Map(roster.map(({ domain, name }) => [domain, name]));

  return (domain) => names.get(domain) ?? domain;
};

/** Where the thread between two creatures is read, whichever is named first. */
export const threadPath = (one: string, other: string): string => {
  const [first, second] = pairOf(one, other);

  return `/between/${first}/${second}`;
};
