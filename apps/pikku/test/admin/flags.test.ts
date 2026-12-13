import { describe, expect, it } from "bun:test";

import { readArgs } from "../../scripts/admin/flags.ts";

/** What is said of something typed that cannot be made out. */
const whyNot = (...args: string[]): string => {
  const read = readArgs(args);

  return read.ok ? "made out" : read.why;
};

/** What follows every such line. */
const HELP =
  "--help shows what there is. To make something happen that begins with a dash, put -- before the sentence.";

describe("what is typed after the admin command", () => {
  it("is a command, the words that follow it and the flags", () => {
    expect(
      readArgs(["gifts", "--limit", "5", "--live", "--to", "https://a.example"])
    ).toStrictEqual({
      ok: true,
      typed: {
        command: "gifts",
        help: false,
        json: false,
        limit: "5",
        live: true,
        to: "https://a.example",
        words: [],
      },
    });
  });

  it("may be nothing at all, or only a wish for help", () => {
    const nothing = readArgs([]);
    const help = readArgs(["--help"]);

    expect(nothing.ok ? nothing.typed.command : null).toBeUndefined();
    expect(help.ok ? help.typed.help : null).toBeTruthy();
  });

  it("is said in a plain line when a flag is not one, or has nothing after it", () => {
    expect(whyNot("gifts", "--limt", "5")).toBe(
      `Unknown option '--limt'. ${HELP}`
    );
    expect(whyNot("gifts", "--limit")).toBe(
      `Option '--limit <value>' argument missing. ${HELP}`
    );
  });

  it("takes a sentence that begins with a dash once it is put after two", () => {
    const sentence = "-5 degrees at the Cove";
    const read = readArgs(["happen", "--", sentence]);

    expect(whyNot("happen", sentence)).toEndWith(HELP);
    expect(whyNot("happen", sentence)).not.toContain("\n");
    expect(read.ok ? read.typed.words : null).toStrictEqual([sentence]);
  });
});
