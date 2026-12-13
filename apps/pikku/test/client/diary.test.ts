import { describe, expect, it } from "bun:test";

import { PARTS, partOf } from "../../src/client/diary/parts.ts";
import { describeDay } from "../../src/client/diary/words.ts";
import type { DiaryEntry } from "../../src/world/pages.ts";

const KINDS = [
  "woke",
  "thought",
  "arrived",
  "finished",
  "said",
  "read",
  "refused",
  "made",
  "gift",
  "mention",
  "posted",
  "letter",
  "mailed",
  "happened",
  "thought",
  "slept",
] as const;

const DAY: readonly DiaryEntry[] = KINDS.map((kind, index) => ({
  at: index,
  errand: null,
  kind,
  link: null,
  mood: null,
  place: null,
  text: `${kind} ${index}`,
}));

const kindsIn = (part: (typeof PARTS)[number]): string[] =>
  partOf(DAY, part).map((entry) => entry.kind);

describe("the two parts of a day in the diary", () => {
  it("has the thoughts first, and the events after", () => {
    expect(PARTS).toStrictEqual(["thoughts", "events"]);
  });

  it("keeps what was on Pikku's mind apart from the comings and goings", () => {
    expect(kindsIn("thoughts")).toStrictEqual([
      "thought",
      "said",
      "read",
      "made",
      "posted",
      "mailed",
      "thought",
    ]);
  });

  it("has a letter Pikku posted among the thoughts, and not one that came for Pikku", () => {
    expect(kindsIn("thoughts")).toContain("mailed");
    expect(kindsIn("thoughts")).not.toContain("letter");
    expect(kindsIn("events")).toContain("letter");
    expect(kindsIn("events")).toContain("mailed");
  });

  it("has everything that happened as an event, and no thought", () => {
    expect(kindsIn("events")).toStrictEqual(
      KINDS.filter((kind) => kind !== "thought")
    );
  });

  it("leaves each part in the order the day was in", () => {
    const times = partOf(DAY, "thoughts").map((entry) => entry.at);

    expect(times).toStrictEqual(times.toSorted((one, other) => one - other));
  });
});

describe("which day a page of the diary is", () => {
  it("is said from today backwards, and never as a number of Pikku's days", () => {
    expect(describeDay(0)).toBe("Today");
    expect(describeDay(1)).toBe("Yesterday");
    expect(describeDay(2)).toBe("2 days ago");
    expect(describeDay(40)).toBe("40 days ago");
  });
});
