import { describe, expect, it } from "bun:test";

import { clip } from "../../src/server/text.ts";

describe("a line cut to length", () => {
  it("is left alone when it fits, on one line", () => {
    expect(clip("  One line,\nand another.  ", 40)).toBe(
      "One line, and another."
    );
  });

  it("is cut at a word where one ends in its second half", () => {
    expect(clip("A wander down to the water's edge", 20)).toBe(
      "A wander down to\u2026"
    );
  });

  it("is never cut through the middle of a character", () => {
    const cut = clip(`${"a".repeat(9)}\u{1F600}${"b".repeat(20)}`, 11);

    expect(cut).toBe(`${"a".repeat(9)}\u2026`);
  });
});
