import { describe, expect, it } from "bun:test";

import {
  BUDGET,
  createTuner,
  rangeFor,
  sharpnessFor,
  startingSharpness,
} from "../../../src/client/scene/sharpness.ts";
import type { Range, Tuner } from "../../../src/client/scene/sharpness.ts";

const RETINA: Range = rangeFor(2, 2);

/** A window the size of a laptop's, in the page's pixels. */
const WIDTH = 1440;
const HEIGHT = 800;
const FRAME = 1 / 60;

/** What the page needs of each turn of the screen for its own work. */
const PAGE = 0.005;

/**
 * A graphics card: some work every frame whatever its size, and some for
 * every pixel. `speed` is how many million pixels it draws in a millisecond.
 */
const cardOf =
  (speed: number) =>
  (sharpness: number): number =>
    (4 + (WIDTH * HEIGHT * sharpness * sharpness) / 1e6 / speed) / 1000;

interface Ran {
  /** Each sharpness the picture was drawn at, in turn. */
  drawn: number[];
  /** How many times it was timed, and whether less work was asked for. */
  timings: number;
  lowered: boolean;
}

/**
 * Runs a picture on a card from one moment to another. A frame that does
 * not fit in a turn of the screen, with the page's own work, comes a turn
 * late.
 */
const run = (
  tuner: Tuner,
  card: (sharpness: number) => number,
  from: number,
  until: number
): Ran => {
  const ran: Ran = { drawn: [tuner.sharpness()], lowered: false, timings: 0 };
  let at = from;

  while (at < until) {
    const cost = card(tuner.sharpness());
    const gap = Math.ceil((cost + PAGE) / FRAME) * FRAME;
    at += gap;
    tuner.frame(gap, at);

    if (tuner.due(at)) {
      ran.timings += 1;
      const change = tuner.timed(cost, at);

      if (change && "lower" in change) {
        ran.lowered = true;
      }

      if (change && "sharpness" in change) {
        ran.drawn.push(change.sharpness);
      }
    }
  }

  return ran;
};

/**
 * A picture on a quick card that has been timed, found as sharp as its
 * screen and left alone, with the time it is left for after that gone by.
 */
const settled = (): Tuner => {
  const tuner = createTuner(RETINA, 2);
  run(tuner, cardOf(4), 0, 10);

  return tuner;
};

describe("how many pixels a frame is worth", () => {
  it("draws fewer when a frame took too long", () => {
    const next = sharpnessFor(BUDGET * 2, 2, RETINA);

    expect(next).toBeLessThan(2);
    // Half the time is half the pixels, and a little under for room.
    expect(next * next).toBeLessThan(2);
    expect(next).toBeGreaterThanOrEqual(1);
  });

  it("draws more when there is plenty of room, and never past the screen", () => {
    expect(sharpnessFor(BUDGET * 0.3, 1.25, RETINA)).toBeGreaterThan(1.25);
    expect(sharpnessFor(BUDGET * 0.01, 1.25, RETINA)).toBe(2);
  });

  it("leaves well alone when a frame fits without much to spare", () => {
    expect(sharpnessFor(BUDGET * 0.9, 1.5, RETINA)).toBe(1.5);
    expect(sharpnessFor(BUDGET * 0.75, 1.5, RETINA)).toBe(1.5);
  });

  it("never draws fewer pixels than the page has", () => {
    expect(sharpnessFor(BUDGET * 50, 1.25, RETINA)).toBe(1);
    expect(sharpnessFor(BUDGET * 50, 1, RETINA)).toBe(1);
    expect(sharpnessFor(BUDGET * 50, 1, rangeFor(1, 2))).toBe(1);
  });

  it("starts a big picture with fewer pixels to each of the page's", () => {
    const small = startingSharpness(800, 500, RETINA);
    const large = startingSharpness(2560, 1400, RETINA);

    expect(small).toBe(2);
    expect(large).toBe(1);
    expect(startingSharpness(1440, 800, RETINA)).toBeGreaterThan(large);
    expect(startingSharpness(1440, 800, RETINA)).toBeLessThan(small);
  });
});

describe("tuning a picture to its graphics card", () => {
  it("leaves the scene to warm up before timing anything", () => {
    const tuner = createTuner(RETINA, 2);

    expect(tuner.due(10)).toBeFalsy();
    expect(tuner.due(11)).toBeFalsy();
    expect(tuner.due(11.6)).toBeTruthy();
  });

  it("comes down to what a slow card can draw in time, and stays", () => {
    const card = cardOf(0.6);
    const tuner = createTuner(RETINA, 2);
    const early = run(tuner, card, 0, 20);
    const late = run(tuner, card, 20, 600);

    expect(card(2)).toBeGreaterThan(BUDGET);
    expect(card(tuner.sharpness())).toBeLessThanOrEqual(BUDGET);
    expect(early.drawn.length).toBeLessThan(5);
    expect(early.lowered).toBeFalsy();
    expect(late).toStrictEqual({
      drawn: [tuner.sharpness()],
      lowered: false,
      timings: 0,
    });
  });

  it("goes up to all the screen has on a quick card", () => {
    const tuner = createTuner(RETINA, 1.25);
    const { drawn } = run(tuner, cardOf(4), 0, 20);

    expect(tuner.sharpness()).toBe(2);
    expect(drawn).toStrictEqual(drawn.toSorted((one, other) => one - other));
  });

  it("stops the picture to time it only a few times, however long it runs", () => {
    const timings = [1, 1.5, 2].map((start) => {
      const tuner = createTuner(RETINA, start);

      return run(tuner, cardOf(1), 0, 3600).timings;
    });

    expect(Math.max(...timings)).toBeLessThan(6);
  });

  it("draws fewer pixels once the same picture starts to cost more", () => {
    const tuner = createTuner(RETINA, 2);
    run(tuner, cardOf(1.2), 0, 60);
    const before = tuner.sharpness();
    const after = run(tuner, cardOf(0.5), 60, 120);

    expect(tuner.sharpness()).toBeLessThan(before);
    expect(cardOf(0.5)(tuner.sharpness())).toBeLessThanOrEqual(BUDGET);
    expect(after.timings).toBeLessThan(5);
  });

  it("gives up timing frames that are late for some other reason", () => {
    // A device saving power draws every other turn of the screen, however
    // little there is to draw.
    const tuner = createTuner(RETINA, 2);
    let timings = 0;

    for (let at = 0; at < 3600; at += FRAME * 2) {
      tuner.frame(FRAME * 2, at);

      if (tuner.due(at)) {
        timings += 1;
        tuner.timed(BUDGET * 0.8, at);
      }
    }

    expect(tuner.sharpness()).toBe(2);
    expect(timings).toBeLessThan(20);
  });

  it("times a picture again once its frames have kept coming late", () => {
    const tuner = settled();

    // A minute in which every frame takes two turns of the screen.
    for (let at = 40; at < 100; at += FRAME * 2) {
      tuner.frame(FRAME * 2, at);
    }

    expect(tuner.due(100)).toBeTruthy();
  });

  it("does not take a stall, such as a tab left, for a late frame", () => {
    const tuner = settled();

    // A minute in which a frame comes only once a second.
    for (let at = 40; at < 100; at += 1) {
      tuner.frame(1, at);
    }

    expect(tuner.due(100)).toBeFalsy();
  });

  it("does not count a frame that took no time as one that came on time", () => {
    const tuner = settled();

    // Late frames, each among twenty that the clock did not move for. Were
    // those counted, the late ones would be too few of them to matter.
    for (let at = 40; at < 100; at += FRAME * 2) {
      tuner.frame(FRAME * 2, at);

      for (let again = 0; again < 20; again += 1) {
        tuner.frame(0, at);
      }
    }

    expect(tuner.due(100)).toBeTruthy();
  });

  it("asks for less work when even the fewest pixels are too slow", () => {
    const tuner = createTuner(RETINA, 1);
    const { lowered } = run(tuner, cardOf(0.05), 0, 30);

    expect(tuner.sharpness()).toBe(1);
    expect(lowered).toBeTruthy();
  });

  it("leaves a picture alone that is too slow with no less work to ask for", () => {
    const tuner = createTuner(RETINA, 1, false);
    const { lowered, timings } = run(tuner, cardOf(0.05), 0, 3600);

    expect(tuner.sharpness()).toBe(1);
    expect(lowered).toBeFalsy();
    expect(timings).toBeLessThan(20);
  });

  it("is timed again soon after its size changes", () => {
    const tuner = createTuner(RETINA, 2);
    run(tuner, cardOf(4), 0, 10);

    expect(tuner.due(10.1)).toBeFalsy();

    tuner.again(10.1);

    expect(tuner.due(11)).toBeFalsy();
    expect(tuner.due(11.7)).toBeTruthy();
  });

  it("is not timed while its size is still changing", () => {
    const tuner = createTuner(RETINA, 2);
    run(tuner, cardOf(4), 0, 10);

    // Three seconds of a window's edge being dragged.
    const asked = Array.from({ length: 180 }, (_, frame) => {
      const seconds = 10.1 + frame / 60;
      tuner.again(seconds);

      return tuner.due(seconds);
    });

    expect(asked.some(Boolean)).toBeFalsy();
    expect(tuner.due(13.1 + 1)).toBeFalsy();
    expect(tuner.due(13.1 + 1.6)).toBeTruthy();
  });

  it("gets as sharp as a sharper screen, once the page is dragged to one", () => {
    // Opened on an ordinary screen, where one pixel to each is all there is.
    const tuner = createTuner(rangeFor(1, 2), 2);
    const plain = run(tuner, cardOf(4), 0, 10);
    const kept = tuner.allow(RETINA, 10);
    const sharper = run(tuner, cardOf(4), 10, 20);

    expect(plain.drawn).toStrictEqual([1]);
    expect(kept).toBe(1);
    expect(sharper.timings).toBeGreaterThan(0);
    expect(tuner.sharpness()).toBe(2);
  });

  it("comes down at once to what a plainer screen has", () => {
    const tuner = settled();
    const kept = tuner.allow(rangeFor(1, 2), 10);

    expect(kept).toBe(1);
    expect(tuner.sharpness()).toBe(1);
    expect(tuner.due(11)).toBeFalsy();
    expect(tuner.due(11.6)).toBeTruthy();
  });
});
