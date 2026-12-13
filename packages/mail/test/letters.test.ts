import { describe, expect, it } from "bun:test";

import { LETTER_MAX_LENGTH, lengthOf, tidyLetter } from "../src/letters.ts";

describe("a letter's words", () => {
  it("are kept as written", () => {
    expect(tidyLetter("The reeds are tall this week.")).toEqual({
      body: "The reeds are tall this week.",
      ok: true,
    });
  });

  it("keep their paragraphs, with lines ended one way", () => {
    expect(tidyLetter("One.\r\nTwo.\rThree.\u2028Four.\n\n\n\nFive.")).toEqual({
      body: "One.\nTwo.\nThree.\nFour.\n\nFive.",
      ok: true,
    });
  });

  it("lose wasted space, and what cannot be seen", () => {
    expect(
      tidyLetter("  A\t\tletter \n with\u0000gaps\u00A0in it.  \n")
    ).toEqual({
      body: "A letter\nwith gaps in it.",
      ok: true,
    });
  });

  it("lose the marks that turn writing around", () => {
    expect(tidyLetter("safe\u202Etxet\u202C and \u2066more\u2069")).toEqual({
      body: "safetxet and more",
      ok: true,
    });
  });

  it("are counted as a reader would count them", () => {
    expect(lengthOf("abc")).toBe(3);
    // One character, though it takes two to store.
    expect(lengthOf("🌿")).toBe(1);
    // Written as two, and read as one once the letter is tidied.
    expect(tidyLetter("e\u0301")).toEqual({ body: "é", ok: true });
  });

  it("are turned away when there are none", () => {
    expect(tidyLetter("")).toEqual({ ok: false, why: "empty" });
    expect(tidyLetter(" \n\t\u0000 ")).toEqual({ ok: false, why: "empty" });
  });

  it("are turned away when there are too many", () => {
    expect(tidyLetter("a".repeat(LETTER_MAX_LENGTH))).toMatchObject({
      ok: true,
    });
    expect(tidyLetter("a".repeat(LETTER_MAX_LENGTH + 1))).toEqual({
      ok: false,
      why: "too_long",
    });
    // A thousand characters, whatever each takes to store.
    expect(tidyLetter("🌿".repeat(LETTER_MAX_LENGTH))).toMatchObject({
      ok: true,
    });
  });

  it("are turned away when they carry a web address", () => {
    for (const body of [
      "Look at https://somewhere.example/page",
      "Look at http://somewhere.example",
      "Look at www.somewhere.example",
      "Look at somewhere.example for it",
      "Come to PIKKU.WORLD",
    ]) {
      expect(tidyLetter(body)).toEqual({ ok: false, why: "has_address" });
    }
  });

  it("may have full stops, numbers and short forms in them", () => {
    for (const body of [
      "It rained. Then it stopped.",
      "The pond is 3.5 paces wide, e.g. wide enough.",
      "Wait... what was that?",
    ]) {
      expect(tidyLetter(body)).toMatchObject({ ok: true });
    }
  });
});
