import { afterEach, beforeEach, mock } from "bun:test";
import { setTimeout as wait } from "node:timers/promises";

import { act } from "react";

import type { Engine } from "../../src/client/sound/engine.ts";
import type { Mix } from "../../src/client/sound/mix.ts";
import type * as sound from "../../src/client/sound/sound.ts";

/**
 * The island's sound needs a browser's audio and a worker, which the tests
 * have not got. A test that turns sound on runs with this in the engine's
 * place, and with a way out to the speakers that leads nowhere: no noise is
 * made, and what was asked for is kept.
 *
 * Importing this file is what puts the engine's stand-in there, for every
 * test that runs after. `withSound` does the rest for one file of tests.
 */

/** Something asked of the way out to the speakers, or of the engine. */
export type Played =
  | { did: "open" }
  | { did: "shut" }
  | { did: "let go" }
  | { did: "start" }
  | { did: "mix"; levels: Mix }
  | { did: "pop"; rising: boolean }
  | { did: "wake" }
  | { did: "stop" };

/** Everything asked for since the test began, oldest first. */
export const played: Played[] = [];

/**
 * How a browser treats the next way out to be opened: whether it holds it
 * back, as a phone does one opened as a finger goes down, and how many
 * askings to let it go it refuses first.
 */
const browser = { holding: false, refusing: 0 };

/** Has the browser hold back the next way out, until it is let go. */
export const holdBack = (): void => {
  browser.holding = true;
};

/** Has the browser refuse the next askings to let a way out go. */
export const keepHeld = (askings: number): void => {
  browser.refusing = askings;
};

/** The way out to the speakers, in place of the browser's `AudioContext`. */
class Speakers {
  readonly asked = played;
  state: "running" | "suspended";

  constructor() {
    this.asked.push({ did: "open" });
    this.state = browser.holding ? "suspended" : "running";
    browser.holding = false;
  }

  resume(): Promise<void> {
    this.asked.push({ did: "let go" });

    if (browser.refusing > 0) {
      browser.refusing -= 1;

      return Promise.reject(new Error("The browser is holding it back."));
    }

    this.state = "running";

    return Promise.resolve();
  }

  close(): Promise<void> {
    this.asked.push({ did: "shut" });

    return Promise.resolve();
  }
}

/**
 * Whether the engine is to fail the next time it is asked to start, as when
 * what plays through the speakers does not arrive. It fails once.
 */
const trouble = { next: false };

/** Has the engine fail the next time it is asked to start, and only then. */
export const failNextStart = (): void => {
  trouble.next = true;
};

/** What each engine that started was given to call if it later fails. */
const failures: (() => void)[] = [];

/**
 * Has the engine that started last fail, as when what makes its sounds
 * does not arrive after all.
 */
export const failEngine = (): void => {
  failures.at(-1)?.();
};

const startEngine = (_context: AudioContext, onFailed: () => void): Engine => {
  if (trouble.next) {
    trouble.next = false;

    throw new Error("The engine would not start.");
  }

  failures.push(onFailed);
  played.push({ did: "start" });

  return {
    mix: (levels) => {
      played.push({ did: "mix", levels });
    },
    pop: (rising) => {
      played.push({ did: "pop", rising });
    },
    stop: () => {
      played.push({ did: "stop" });
    },
    wake: () => {
      played.push({ did: "wake" });
    },
  };
};

mock.module("../../src/client/sound/engine.ts", () => ({ startEngine }));

/** The module that says whether the island can be heard. */
export type Sound = typeof sound;

/** Each time the sound was loaded afresh, to be turned off after the test. */
const opened: Sound[] = [];

/** How many times that is, in all: no two are loaded under one address. */
let openings = 0;

/**
 * Loads the island's sound afresh, as a page does when it is opened. What
 * the module does when it is first loaded, it does again: it reads what the
 * browser kept, and listens to the window for a click, a tap or a key. It
 * goes on listening until the window is closed.
 */
export const openSound = async (): Promise<Sound> => {
  openings += 1;

  const again: Sound = await import(
    `../../src/client/sound/sound.ts?opened=${openings}`
  );

  opened.push(again);

  return again;
};

/** What the runtime has for a way out to the speakers, which is nothing. */
let own: PropertyDescriptor | undefined;

/**
 * Gives one file of tests a way out to the speakers, and after each test
 * turns the sound off again, so that no other test finds it on. Call it
 * once, at the top of the file, outside any `describe`, after `withPage`.
 */
export const withSound = (): void => {
  beforeEach(async () => {
    own = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");

    Object.defineProperty(globalThis, "AudioContext", {
      configurable: true,
      value: Speakers,
    });

    // The sound every page shares, which a switch on the page turns on.
    opened.push(await import("../../src/client/sound/sound.ts"));
  });

  afterEach(async () => {
    // A switch still on the page hears of it, so React is told to keep up.
    // Sound that was still starting has a moment to find it is not wanted.
    await act(async () => {
      for (const again of opened) {
        again.setSound(false);
      }

      await wait(0);
    });

    opened.length = 0;
    played.length = 0;
    trouble.next = false;
    browser.holding = false;
    browser.refusing = 0;

    if (own) {
      Object.defineProperty(globalThis, "AudioContext", own);
    } else {
      Reflect.deleteProperty(globalThis, "AudioContext");
    }
  });
};
