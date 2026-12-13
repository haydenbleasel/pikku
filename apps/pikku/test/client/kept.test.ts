import { afterEach, describe, expect, it } from "bun:test";

import { keep, kept } from "../../src/client/kept.ts";

/** Somewhere to keep things that behaves as a browser's does. */
const shelf = (): Storage => {
  const words = new Map<string, string>();

  return {
    clear: () => {
      words.clear();
    },
    getItem: (name) => words.get(name) ?? null,
    key: (index) => [...words.keys()][index] ?? null,
    get length() {
      return words.size;
    },
    removeItem: (name) => {
      words.delete(name);
    },
    setItem: (name, word) => {
      words.set(name, word);
    },
  };
};

const refuse = (): never => {
  throw new Error("Nothing may be kept here.");
};

/** A browser that will keep nothing, and says so loudly. */
const refusing = (): Storage => ({
  ...shelf(),
  getItem: refuse,
  removeItem: refuse,
  setItem: refuse,
});

/** What the browser has to keep things in, before a test puts its own there. */
const OWN = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

/** Gives the page somewhere to keep things, for one test. */
const keepIn = (storage: Storage): void => {
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: storage,
  });
};

describe("what the browser keeps for the island", () => {
  afterEach(() => {
    if (OWN) {
      Object.defineProperty(globalThis, "localStorage", OWN);
    } else {
      Reflect.deleteProperty(globalThis, "localStorage");
    }
  });

  it("is given back under the name it was kept under", () => {
    keepIn(shelf());
    keep("pikku-sound", "on");

    expect(kept("pikku-sound")).toBe("on");
    expect(kept("pikku-met")).toBeNull();
  });

  it("is let go of when nothing is kept in its place", () => {
    keepIn(shelf());
    keep("pikku-sound", "on");
    keep("pikku-sound", null);

    expect(kept("pikku-sound")).toBeNull();
  });

  it("is nothing, and no trouble, where the browser will keep nothing", () => {
    keepIn(refusing());

    expect(() => {
      keep("pikku-met", "yes");
      keep("pikku-met", null);
    }).not.toThrow();
    expect(kept("pikku-met")).toBeNull();
  });
});
