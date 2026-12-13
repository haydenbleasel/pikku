import { describe, expect, it } from "bun:test";

import {
  CARD_TIME_SECONDS,
  cardTime,
} from "../../../src/client/scene/maths.ts";

/** How many binary digits a graphics card keeps of a number, after the first. */
const DIGITS = 23;

/** The smallest step a card can tell apart at a time, in seconds. */
const stepAt = (seconds: number): number =>
  2 ** (Math.floor(Math.log2(seconds)) - DIGITS);

describe("a time for the graphics card", () => {
  it("is the scene's own time on a page not long open", () => {
    expect(cardTime(0)).toBe(0);
    expect(cardTime(12.5)).toBe(12.5);
    expect(cardTime(CARD_TIME_SECONDS - 0.25)).toBe(CARD_TIME_SECONDS - 0.25);
  });

  it("begins again every twelve hours", () => {
    expect(CARD_TIME_SECONDS).toBe(12 * 60 * 60);
    expect(cardTime(CARD_TIME_SECONDS)).toBe(0);
    expect(cardTime(CARD_TIME_SECONDS * 30 + 7.5)).toBe(7.5);
  });

  it("is kept finely by the card however long the page has been open", () => {
    const aFortnight = 14 * 24 * 60 * 60 + 0.004;

    // Left to grow, a fortnight's seconds are kept to an eighth of one, so
    // a frame a sixtieth of a second on is the same moment to the card.
    expect(stepAt(aFortnight)).toBe(1 / 8);
    expect(Math.fround(aFortnight + 1 / 60)).toBe(Math.fround(aFortnight));
    expect(stepAt(cardTime(aFortnight))).toBeLessThanOrEqual(1 / 256);
    expect(stepAt(CARD_TIME_SECONDS - 1)).toBeLessThanOrEqual(1 / 256);
  });
});
