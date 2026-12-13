import { afterEach, describe, expect, it } from "bun:test";

import { Menu } from "../../../src/client/hud/menu.tsx";
import { CODE, SUPPORT } from "../../../src/client/routes.ts";
import type { PanelId } from "../../../src/client/routes.ts";
import { draw, withPage } from "../page.ts";
import { click, named, wordsOf } from "./on-the-page.ts";

withPage();

/** Each page the menu asked to have opened, or null to have one shut. */
const opened: (PanelId | null)[] = [];

const onOpen = (panel: PanelId | null): void => {
  opened.push(panel);
};

/** Where a button leads and what it is called, as a screen reader has it. */
const way = (link: Element): string =>
  `${link.getAttribute("aria-label")} at ${link.getAttribute("href")}`;

describe("the buttons in the top corner", () => {
  afterEach(() => {
    opened.length = 0;
  });

  it("has a way to each page of the almanac, then to the docs, to supporting Pikku and to its code", async () => {
    const within = await draw(<Menu onOpen={onOpen} open={null} waiting={0} />);
    const menu = named(within, "More about Pikku");

    expect([...menu.querySelectorAll("a")].map(way)).toStrictEqual([
      "Diary at /diary",
      "Memories at /memories",
      "Gallery at /gallery",
      "Gifts at /gifts",
      "Brain at /brain",
      "Docs, in a new tab at /docs",
      `Support Pikku, in a new tab at ${SUPPORT.href}`,
      `Pikku on GitHub, in a new tab at ${CODE.href}`,
    ]);
  });

  it("opens a page over the island when its button is pressed, and goes nowhere", async () => {
    const within = await draw(<Menu onOpen={onOpen} open={null} waiting={0} />);
    const pressed = await click(named(within, "Diary"));

    expect(opened).toStrictEqual(["diary"]);
    expect(pressed.defaultPrevented).toBeTruthy();
  });

  it("opens another page in place of the one that is open", async () => {
    const within = await draw(
      <Menu onOpen={onOpen} open="diary" waiting={0} />
    );

    await click(named(within, "Gallery"));

    expect(opened).toStrictEqual(["gallery"]);
  });

  it("shuts the page that is open when its own button is pressed", async () => {
    const within = await draw(
      <Menu onOpen={onOpen} open="diary" waiting={0} />
    );

    await click(named(within, "Diary"));

    expect(opened).toStrictEqual([null]);
  });

  it("marks the button of the page that is open, and no other", async () => {
    const within = await draw(
      <Menu onOpen={onOpen} open="gallery" waiting={0} />
    );

    const current = [...within.querySelectorAll('[aria-current="page"]')];

    expect(current).toStrictEqual([named(within, "Gallery")]);
  });

  it("names each button for whoever points at it, but the one whose page is open", async () => {
    const within = await draw(
      <Menu onOpen={onOpen} open="gallery" waiting={0} />
    );

    expect(wordsOf(within, "p")).toStrictEqual([
      "Diary",
      "Memories",
      "Gifts",
      "Brain",
      "Docs",
      "Support Pikku",
      "Pikku on GitHub",
    ]);
  });

  it("leaves a click that asks for a new tab or window to the browser", async () => {
    const within = await draw(<Menu onOpen={onOpen} open={null} waiting={0} />);
    const diary = named(within, "Diary");

    const clicks = [
      await click(diary, { metaKey: true }),
      await click(diary, { ctrlKey: true }),
      await click(diary, { shiftKey: true }),
      await click(diary, { button: 1 }),
    ];

    expect(clicks.filter((made) => made.defaultPrevented)).toStrictEqual([]);
    expect(opened).toStrictEqual([]);
  });

  it("prints how many gifts are in the letterbox on the way to the gifts", async () => {
    const within = await draw(<Menu onOpen={onOpen} open={null} waiting={3} />);

    expect(named(within, "Gifts, 3 in the letterbox").textContent).toBe("3");
    expect(wordsOf(within, "p")).toContain("Gifts: 3 in the letterbox");
  });

  it("prints nothing on it while the letterbox is empty, or on any other button", async () => {
    const within = await draw(<Menu onOpen={onOpen} open={null} waiting={0} />);

    const waiting = await draw(
      <Menu onOpen={onOpen} open={null} waiting={3} />
    );

    expect(named(within, "Gifts").textContent).toBe("");
    expect(named(waiting, "Diary").textContent).toBe("");
  });

  it("opens the docs, the way to support Pikku and its code in a tab of their own", async () => {
    const within = await draw(<Menu onOpen={onOpen} open={null} waiting={0} />);

    const apart = [
      named(within, "Docs, in a new tab"),
      named(within, "Support Pikku, in a new tab"),
      named(within, "Pikku on GitHub, in a new tab"),
    ];

    expect(apart.map((link) => link.getAttribute("target"))).toStrictEqual([
      "_blank",
      "_blank",
      "_blank",
    ]);
    expect(apart.map((link) => link.getAttribute("rel"))).toStrictEqual([
      "noopener noreferrer",
      "noopener noreferrer",
      "noopener noreferrer",
    ]);
  });
});
