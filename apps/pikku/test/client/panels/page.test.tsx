import { describe, expect, it } from "bun:test";

import {
  Count,
  Heading,
  Intro,
  Rule,
  Stamp,
} from "../../../src/client/panels/page.tsx";
import envelope from "../../../src/client/panels/stamps/envelope.webp?url";
import { draw, withPage } from "../page.ts";
import { part, said } from "./almanac.ts";

withPage();

describe("what a page of the almanac is set in", () => {
  it("prints a stamp as a picture with nothing to say for itself", async () => {
    const within = await draw(<Stamp className="h-20 w-20" src={envelope} />);
    const stamp = within.querySelector("img");

    expect(stamp?.getAttribute("src")).toBe(envelope);
    expect(stamp?.getAttribute("alt")).toBe("");
  });

  it("puts a stamp where it is told to, at the size it is told", async () => {
    const within = await draw(<Stamp className="h-20 w-20" src={envelope} />);

    expect(within.querySelector("img")?.className).toContain("h-20 w-20");
  });

  it("opens with a sentence on what the page shows", async () => {
    const within = await draw(<Intro stamp={null}>A test of an intro.</Intro>);

    expect(said(within, "p")).toStrictEqual(["A test of an intro."]);
    expect(within.querySelector("img")).toBeNull();
  });

  it("runs that sentence round a stamp when the page has one", async () => {
    const within = await draw(
      <Intro stamp={envelope}>A test of an intro.</Intro>
    );

    const stamp = within.querySelector("p img");

    expect(stamp?.getAttribute("src")).toBe(envelope);
    expect(said(within, "p")).toStrictEqual(["A test of an intro."]);
  });

  it("names a part of a page, so that the part can go by its heading", async () => {
    const within = await draw(
      <section aria-labelledby="tested">
        <Heading id="tested">A test of a heading</Heading>
        <Count>3 of 4</Count>
      </section>
    );

    expect(said(within, "h3")).toStrictEqual(["A test of a heading"]);
    expect(part(within, "A test of a heading").textContent).toContain("3 of 4");
  });

  it("sets a number beside a heading", async () => {
    const within = await draw(<Count>3 of 4</Count>);

    expect(within.textContent).toBe("3 of 4");
  });

  it("rules a line across the page", async () => {
    const within = await draw(
      <>
        <p>Above.</p>
        <Rule />
        <p>Below.</p>
      </>
    );

    expect(
      [...within.children].map((child) => child.tagName.toLowerCase())
    ).toStrictEqual(["p", "hr", "p"]);
  });
});
