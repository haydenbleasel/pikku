import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import type { Mock } from "bun:test";

import { Boundary } from "../../../src/client/hud/boundary.tsx";
import { draw, press, withPage } from "../page.ts";
import { worded } from "./on-the-page.ts";

withPage();

/** What is said in place of a page that could not be drawn. */
const SORRY = "This page could not be shown just now. Try again.";

/** React's way of saying what went wrong, kept quiet for a test. */
let complaints: Mock<typeof console.error> | undefined;

/** Whether the test's page can be drawn at the moment. */
const world = { broken: false };

/** A page that cannot be drawn while the world it is for is broken. */
const Page = () => {
  if (world.broken) {
    throw new Error("A test's page that cannot be drawn.");
  }

  return <p>All of the page.</p>;
};

/** A page inside what holds it, with the island still beside it. */
const Viewer = () => (
  <>
    <h1>The island</h1>
    <Boundary>
      <Page />
    </Boundary>
  </>
);

describe("what holds a page of the almanac", () => {
  beforeEach(() => {
    // React says loudly what could not be drawn, which is the point here.
    complaints = spyOn(console, "error").mockReturnValue(undefined);
  });

  afterEach(() => {
    world.broken = false;
    complaints?.mockRestore();
  });

  it("shows a page that can be drawn", async () => {
    const within = await draw(<Viewer />);

    expect(within.textContent).toBe("The islandAll of the page.");
  });

  it("stands in for a page that cannot be drawn, and leaves the rest be", async () => {
    world.broken = true;
    const within = await draw(<Viewer />);

    expect(within.textContent).toBe(`The island${SORRY}`);
  });

  it("draws the page again when asked to try again", async () => {
    world.broken = true;
    const within = await draw(<Viewer />);
    world.broken = false;
    await press(worded(within, "button", "Try again."));

    expect(within.textContent).toBe("The islandAll of the page.");
  });

  it("stands in again for a page that still cannot be drawn", async () => {
    world.broken = true;
    const within = await draw(<Viewer />);
    await press(worded(within, "button", "Try again."));

    expect(within.textContent).toBe(`The island${SORRY}`);
  });
});
