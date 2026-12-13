import { afterEach, beforeEach } from "bun:test";
import { setTimeout as wait } from "node:timers/promises";

import { act } from "react";

/**
 * The pages of the almanac ask the server again every so often, and the
 * shortest of those waits is a quarter of a minute. No test sits through
 * one. The browser's way of doing a thing every so often is stood in for
 * here, so that a test can see what a page asked for and have its time come.
 */

/** Something a page has asked to have done every so often. */
interface Round {
  /** How often, in real milliseconds. */
  everyMs: number;
  /** Does it once, as the browser would when its time came. */
  run: () => void;
}

/** What is being done every so often at the moment, oldest first. */
const held = new Set<Round>();

/** How often each thing is being done at the moment, oldest first. */
export const rounds = (): number[] => [...held].map((round) => round.everyMs);

/** Has the time come for everything that is done every so often. */
export const comeRound = async (): Promise<void> => {
  await act(async () => {
    for (const round of held) {
      round.run();
    }

    await wait(0);
  });
};

// A page stops a round with what it was handed when the round began. Here
// that is the round itself, which the browser's own `clearInterval` makes
// nothing of if it is ever handed one.
const begin = (run: () => void, everyMs: number): Round => {
  const round = { everyMs, run };
  held.add(round);

  return round;
};

const end = (round: Round): void => {
  held.delete(round);
};

const STOOD_IN = [
  { name: "setInterval", value: begin },
  { name: "clearInterval", value: end },
] as const;

/**
 * Stands in for the browser's rounds for each test of a file, and puts the
 * browser's own back after it. Call it once, at the top of the file.
 */
export const withRounds = (): void => {
  let own: (PropertyDescriptor | undefined)[] = [];

  beforeEach(() => {
    own = STOOD_IN.map(({ name }) =>
      Object.getOwnPropertyDescriptor(globalThis, name)
    );

    for (const { name, value } of STOOD_IN) {
      Object.defineProperty(globalThis, name, {
        configurable: true,
        value,
        writable: true,
      });
    }
  });

  afterEach(() => {
    for (const [index, { name }] of STOOD_IN.entries()) {
      const was = own[index];

      if (was) {
        Object.defineProperty(globalThis, name, was);
      } else {
        Reflect.deleteProperty(globalThis, name);
      }
    }

    held.clear();
  });
};
