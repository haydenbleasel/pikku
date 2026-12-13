import { describe, expect, it } from "bun:test";

import { countMade, describeMade } from "../../src/client/gallery/words.ts";
import type { MadeThing } from "../../src/world/pages.ts";

const KITE: MadeThing = {
  at: 0,
  day: 3,
  height: 600,
  id: 1,
  shows: "A kite of green leaves on a string.",
  title: "Leaf Kite",
  what: "a kite out of leaves",
  width: 800,
};

describe("the words beside something Pikku made", () => {
  it("say what Pikku set out to make, and not which day it was", () => {
    expect(describeMade(KITE)).toBe(
      "Pikku set out to make “a kite out of leaves”."
    );
  });

  it("count the things in plain words", () => {
    expect(countMade(1)).toBe("One thing so far.");
    expect(countMade(12)).toBe("12 things so far.");
    expect(countMade(61, 60)).toBe(
      "61 things so far. The latest 60 are shown."
    );
  });
});
