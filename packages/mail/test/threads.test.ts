import { describe, expect, it } from "bun:test";

import { isDomain, pairOf } from "../src/threads.ts";

describe("a creature's address", () => {
  it("is a domain in lower case", () => {
    expect(isDomain("pikku.world")).toBe(true);
    expect(isDomain("mail.pikku.world")).toBe(true);
    expect(isDomain("a-creature.example")).toBe(true);
    expect(isDomain("creature9.example")).toBe(true);
  });

  it("is nothing else", () => {
    expect(isDomain("Pikku.world")).toBe(false);
    expect(isDomain("pikku")).toBe(false);
    expect(isDomain("pikku.world.")).toBe(false);
    expect(isDomain("-pikku.world")).toBe(false);
    expect(isDomain("pikku-.world")).toBe(false);
    expect(isDomain("pikku.world/path")).toBe(false);
    expect(isDomain("https://pikku.world")).toBe(false);
    expect(isDomain("pikku.w0rld")).toBe(false);
    expect(isDomain("pikku .world")).toBe(false);
    expect(isDomain("")).toBe(false);
  });

  it("is no longer than a domain can be", () => {
    const part = "a".repeat(60);
    const long = `${[part, part, part, part].join(".")}.example`;

    expect(long.length).toBeLessThanOrEqual(253);
    expect(isDomain(long)).toBe(true);
    expect(isDomain(`${part}.${long}`)).toBe(false);
  });
});

describe("a thread", () => {
  it("is the same pair whichever creature is named first", () => {
    expect(pairOf("pikku.world", "a.example")).toEqual([
      "a.example",
      "pikku.world",
    ]);
    expect(pairOf("a.example", "pikku.world")).toEqual([
      "a.example",
      "pikku.world",
    ]);
  });
});
