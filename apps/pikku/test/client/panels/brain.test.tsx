import { describe, expect, it } from "bun:test";

import { Brain } from "../../../src/client/panels/brain.tsx";
import type { BrainPage } from "../../../src/world/pages.ts";
import { asked, draw, settle, withPage } from "../page.ts";
import {
  addressOf,
  keep,
  keepFailing,
  keepWaiting,
  part,
  said,
} from "./almanac.ts";
import { rounds, withRounds } from "./rounds.ts";

/** A Pikku that has added nothing yet to who it began as. */
const NEW: BrainPage = {
  curious: [],
  persona: "A test persona, which no page shows.",
  skills: [],
  traits: [],
  views: [],
  wonders: [],
};

/** A Pikku some days on, with something under every heading. */
const GROWN: BrainPage = {
  ...NEW,
  curious: [
    { lasting: true, subject: "test tides" },
    { lasting: false, subject: "test kites" },
    { lasting: true, subject: "test frogs" },
    { lasting: false, subject: "test moss" },
  ],
  skills: [
    { madeOn: 2, text: "A first test skill." },
    { madeOn: 4, text: "A second test skill." },
  ],
  traits: [{ madeOn: 3, text: "A test trait." }],
  views: [
    {
      about: "A settled test question?",
      heldSince: 5,
      text: "A settled test view.",
    },
  ],
  wonders: [
    {
      askedOn: 2,
      stage: "leaning",
      text: "A leaning test question?",
      view: "A test view so far.",
    },
    {
      askedOn: 3,
      stage: "carried",
      text: "A carried test question?",
      view: null,
    },
    {
      askedOn: 4,
      stage: "passing",
      text: "A passing test question?",
      view: null,
    },
  ],
};

const HEADINGS = [
  "What Pikku has become",
  "What Pikku has worked out",
  "What Pikku is curious about",
  "What Pikku wonders about",
  "What Pikku has come to think",
] as const;

/** Opens the page on a Pikku, once the server has answered. */
const open = async (page: BrainPage): Promise<HTMLElement> => {
  keep(new Map([["/api/brain", page]]));
  const within = await draw(<Brain />);
  await settle();

  return within;
};

/** What each line of a list says, part by part: found by a heading. */
const listed = (within: HTMLElement, heading: string): string[][] =>
  [...part(within, heading).querySelectorAll("li")].map((line) =>
    line.children.length === 0 ? [line.textContent ?? ""] : said(line, "span")
  );

withPage();

withRounds();

describe("the page on who Pikku is", () => {
  it("says it is thinking until the server answers", async () => {
    keepWaiting();
    const within = await draw(<Brain />);

    expect(said(within, "output")).toStrictEqual(["Thinking…"]);
    expect(said(within, "h3")).toStrictEqual([]);
  });

  it("asks the server who Pikku is, once and no more", async () => {
    await open(NEW);

    expect(asked.map(addressOf)).toStrictEqual(["/api/brain"]);
    expect(rounds()).toStrictEqual([]);
  });

  it("says Pikku could not be reached when the server is in trouble", async () => {
    keepFailing();
    const within = await draw(<Brain />);
    await settle();

    expect(said(within, "output")).toStrictEqual([
      "Pikku could not be reached. Try again in a moment.",
    ]);
  });

  it("says the same when the server has no such page", async () => {
    keep(new Map());
    const within = await draw(<Brain />);
    await settle();

    expect(said(within, "output")).toStrictEqual([
      "Pikku could not be reached. Try again in a moment.",
    ]);
  });

  it("has five parts, each under a heading of its own", async () => {
    const within = await open(NEW);

    expect(said(within, "h3")).toStrictEqual([...HEADINGS]);
    expect(said(within, "output")).toStrictEqual([]);
  });

  it("says of each part of a new Pikku that there is nothing there yet", async () => {
    const within = await open(NEW);

    expect(
      HEADINGS.map((heading) => said(part(within, heading), "p"))
    ).toStrictEqual([
      ["Pikku has not changed yet. It happens slowly, a little at a time."],
      ["Pikku has not worked anything out yet."],
      ["Nothing has taken Pikku’s interest yet."],
      ["Pikku has not been left wondering about anything yet."],
      ["Nothing has settled yet. A view has to stand for some days first."],
    ]);
  });

  it("lists what Pikku has become and what Pikku has worked out", async () => {
    const within = await open(GROWN);

    expect(listed(within, "What Pikku has become")).toStrictEqual([
      ["A test trait."],
    ]);
    expect(listed(within, "What Pikku has worked out")).toStrictEqual([
      ["A first test skill."],
      ["A second test skill."],
    ]);
  });

  it("tells what Pikku keeps coming back to from what is only lately", async () => {
    const within = await open(GROWN);

    expect(
      said(part(within, "What Pikku is curious about"), "p")
    ).toStrictEqual([
      "Keeps coming back to: test tides, test frogs",
      "Lately: test kites, test moss",
    ]);
  });

  it("leaves out the line for what Pikku keeps coming back to when there is none", async () => {
    const within = await open({
      ...NEW,
      curious: [{ lasting: false, subject: "test kites" }],
    });

    expect(
      said(part(within, "What Pikku is curious about"), "p")
    ).toStrictEqual(["Lately: test kites"]);
  });

  it("leaves out the line for lately when all of it has lasted", async () => {
    const within = await open({
      ...NEW,
      curious: [{ lasting: true, subject: "test tides" }],
    });

    expect(
      said(part(within, "What Pikku is curious about"), "p")
    ).toStrictEqual(["Keeps coming back to: test tides"]);
  });

  it("says how far along each question is, with what Pikku thinks so far", async () => {
    const within = await open(GROWN);

    expect(listed(within, "What Pikku wonders about")).toStrictEqual([
      ["A leaning test question?", "So far: A test view so far."],
      ["A carried test question?", "Keeps coming back"],
      ["A passing test question?", "Asked once"],
    ]);
  });

  it("gives each thing Pikku has come to think with the question it began as", async () => {
    const within = await open(GROWN);

    expect(listed(within, "What Pikku has come to think")).toStrictEqual([
      ["A settled test view.", "It began as: A settled test question?"],
    ]);
  });

  it("does not show the persona Pikku began with", async () => {
    const within = await open(GROWN);

    expect(within.textContent).not.toContain(GROWN.persona);
    expect(within.textContent).toContain("Nobody wrote any of this for Pikku.");
  });
});
