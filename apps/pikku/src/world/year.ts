import { dayStartAt, utcOffsetAt } from "./clock.ts";

/**
 * The slow year. What is in flower and in fruit on the island follows the
 * calendar the island keeps its clock by, a month at a time. It is a pure
 * function of the time with no chance in it, so every world has the same
 * year, and the server and every viewer agree on it without asking.
 *
 * Nothing here is for anything. The orange trees, the berry bushes, the
 * gourds and the bees each keep their own months, so that something on the
 * island has changed in most months of the year.
 */

export const MONTHS = 12;

/**
 * The month on the island's calendar, with 0 for January. A day on the
 * island runs from one waking to the next, so the small hours of the first
 * of a month still belong to the month before.
 */
export const monthAt = (at: number): number => {
  const began = dayStartAt(at);

  return new Date(began + utcOffsetAt(began)).getUTCMonth();
};

/** The orange trees: in blossom, then in green fruit that turns and ripens. */
export type Oranges = "blossom" | "green" | "turning" | "ripe";

/** The berry bushes: in flower, in fruit, or neither. */
export type Berries = "flower" | "ripe" | "over";

/** The gourds: not yet up, small and green, or fat and ripe. */
export type Gourds = "none" | "growing" | "ripe";

/** The bees at the hives: about in numbers, a few of them, or not at all. */
export type Bees = "busy" | "few" | "quiet";

/** How everything that keeps the year is, at one time of it. */
export interface Year {
  oranges: Oranges;
  berries: Berries;
  gourds: Gourds;
  bees: Bees;
}

/**
 * Each of them month by month, from January. The oranges blossom in spring
 * and ripen over the winter, as oranges do. The berries come in summer and
 * the gourds in autumn, and the bees keep in through the cold.
 */
const ORANGES: readonly Oranges[] = [
  "ripe",
  "ripe",
  "blossom",
  "blossom",
  "green",
  "green",
  "green",
  "green",
  "green",
  "turning",
  "turning",
  "ripe",
];

const BERRIES: readonly Berries[] = [
  "over",
  "over",
  "over",
  "flower",
  "flower",
  "ripe",
  "ripe",
  "ripe",
  "over",
  "over",
  "over",
  "over",
];

const GOURDS: readonly Gourds[] = [
  "none",
  "none",
  "none",
  "none",
  "none",
  "growing",
  "growing",
  "growing",
  "ripe",
  "ripe",
  "ripe",
  "none",
];

const BEES: readonly Bees[] = [
  "quiet",
  "quiet",
  "busy",
  "busy",
  "busy",
  "busy",
  "busy",
  "busy",
  "busy",
  "few",
  "few",
  "quiet",
];

/** How the year is in a month, counted from 0 for January. */
export const yearOf = (month: number): Year => {
  const index = ((Math.floor(month) % MONTHS) + MONTHS) % MONTHS;

  return {
    bees: BEES[index] ?? "quiet",
    berries: BERRIES[index] ?? "over",
    gourds: GOURDS[index] ?? "none",
    oranges: ORANGES[index] ?? "ripe",
  };
};

/** How the year is at a moment. */
export const yearAt = (at: number): Year => yearOf(monthAt(at));
