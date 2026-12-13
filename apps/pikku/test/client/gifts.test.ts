import { describe, expect, it } from "bun:test";

import { fitWithin } from "../../src/client/gifts/shrink.ts";
import {
  REFUSALS,
  describeArrival,
  describeKept,
  describeLeft,
  describeOwn,
  describeWaiting,
  nameOfKind,
} from "../../src/client/gifts/words.ts";
import {
  describeGifts,
  describeLetterbox,
  describeMarks,
} from "../../src/client/scene/gifts.ts";
import type { GiftOnMap } from "../../src/world/gifts.ts";
import type { OwnGift } from "../../src/world/pages.ts";

const own = (fields: Partial<OwnGift>): OwnGift => ({
  fate: null,
  id: "gift-1",
  kind: "note",
  leftAt: 1,
  place: "cove",
  ...fields,
});

describe("what a visitor is told about their own gift", () => {
  it("says it went into the letterbox until Pikku has looked at it", () => {
    expect(describeOwn(own({ place: "office" }))).toBe(
      "It went into the letterbox at the Post Office. Pikku has not looked at it yet."
    );
  });

  it("says where it is, and that Pikku looks in when next there and awake", () => {
    expect(describeArrival(own({ kind: "picture", place: "office" }))).toBe(
      "Your picture is in the letterbox at the Post Office. Pikku looks in when Pikku is next there and awake."
    );
    expect(describeArrival(own({ place: null }))).toBe(
      "Your note is in the letterbox at the island. Pikku looks in when Pikku is next there and awake."
    );
  });

  it("goes on naming the place an older gift was left at", () => {
    expect(describeOwn(own({ place: "hollow" }))).toBe(
      "It went into the letterbox at the Hollow. Pikku has not looked at it yet."
    );
  });

  it("says what became of it afterwards", () => {
    expect(describeOwn(own({ fate: "kept" }))).toBe("Pikku kept it.");
    expect(describeOwn(own({ fate: "gone" }))).toBe(
      "Pikku had a look and let it go."
    );
    expect(describeOwn(own({ fate: "food" }))).toContain("never food");
    expect(describeOwn(own({ fate: "unfit", place: null }))).toBe(
      "It could not be left on the island."
    );
  });

  it("has a plain sentence for every reason something cannot be left", () => {
    const sentences = Object.values(REFUSALS);

    expect(sentences).toHaveLength(7);
    expect(sentences.every((sentence) => sentence.endsWith("."))).toBeTruthy();
  });

  it("says how many more things can be left today", () => {
    expect([0, 1, 2].map((left) => describeLeft(left))).toStrictEqual([
      "No more today",
      "One more today",
      "2 more today",
    ]);
  });
});

const mark = (state: GiftOnMap["state"], id: string): GiftOnMap => ({
  id,
  kind: "note",
  place: "cove",
  state,
});

describe("what anyone is told about the gifts", () => {
  it("says who left something Pikku kept, and where and when it was found", () => {
    const kept = {
      at: 1,
      caption: null,
      day: 3,
      from: "Sam",
      id: "gift-1",
      kind: "note" as const,
      note: "Hello!",
      place: "jetty" as const,
    };

    expect(describeKept(kept)).toBe("From Sam, found at the Jetty");
    expect([nameOfKind("note"), nameOfKind("picture")]).toStrictEqual([
      "A note",
      "A picture",
    ]);
  });

  it("counts what is waiting in words", () => {
    expect([0, 1, 4].map((waiting) => describeWaiting(waiting))).toStrictEqual([
      "The letterbox is empty just now.",
      "One gift is in the letterbox, waiting for Pikku to look in.",
      "4 gifts are in the letterbox, waiting for Pikku to look in.",
    ]);
  });

  it("puts the letterbox and what Pikku kept at a place into words", () => {
    expect(describeLetterbox(2)).toBe(
      "The letterbox at the Post Office: 2 gifts waiting for Pikku to look in"
    );
    expect(describeMarks("the Cove", 1)).toBe("the Cove: 1 that Pikku kept");
  });

  it("counts another creature's letters in the letterbox apart from the gifts", () => {
    expect(
      [
        [1, 0],
        [0, 1],
        [0, 3],
        [2, 1],
        [0, 0],
      ].map(([gifts, letters]) => describeLetterbox(gifts ?? 0, letters))
    ).toStrictEqual([
      "The letterbox at the Post Office: 1 gift waiting for Pikku to look in",
      "The letterbox at the Post Office: 1 letter waiting for Pikku to look in",
      "The letterbox at the Post Office: 3 letters waiting for Pikku to look in",
      "The letterbox at the Post Office: 2 gifts and 1 letter waiting for Pikku to look in",
      "The letterbox at the Post Office: nothing waiting for Pikku to look in",
    ]);
  });

  it("says what is in the letterbox, then what Pikku kept at each place", () => {
    expect(
      describeGifts([
        mark("waiting", "a"),
        mark("waiting", "b"),
        mark("kept", "c"),
      ])
    ).toStrictEqual([
      "The letterbox at the Post Office: 2 gifts waiting for Pikku to look in",
      "the Cove: 1 that Pikku kept",
    ]);
    expect(describeGifts([mark("kept", "c")])).toStrictEqual([
      "the Cove: 1 that Pikku kept",
    ]);
    expect(describeGifts([])).toStrictEqual([]);
  });

  it("says a letter is in the letterbox where no visitor has left a thing", () => {
    expect(describeGifts([], 2)).toStrictEqual([
      "The letterbox at the Post Office: 2 letters waiting for Pikku to look in",
    ]);
    expect(
      describeGifts([mark("waiting", "a"), mark("kept", "c")], 1)
    ).toStrictEqual([
      "The letterbox at the Post Office: 1 gift and 1 letter waiting for Pikku to look in",
      "the Cove: 1 that Pikku kept",
    ]);
    expect(describeGifts([mark("kept", "c")], 0)).toStrictEqual([
      "the Cove: 1 that Pikku kept",
    ]);
  });
});

describe("the size a picture is sent at", () => {
  it("is no longer than allowed along its longer side, in the same shape", () => {
    expect(fitWithin(4000, 3000, 1024)).toStrictEqual({
      height: 768,
      width: 1024,
    });
    expect(fitWithin(600, 2400, 1024)).toStrictEqual({
      height: 1024,
      width: 256,
    });
  });

  it("is its own size if it is small already, and never nothing", () => {
    expect(fitWithin(320, 240, 1024)).toStrictEqual({
      height: 240,
      width: 320,
    });
    expect(fitWithin(5000, 1, 1024)).toStrictEqual({ height: 1, width: 1024 });
  });
});
