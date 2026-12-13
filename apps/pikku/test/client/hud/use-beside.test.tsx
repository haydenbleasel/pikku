import { afterEach, describe, expect, it } from "bun:test";

import type { DetachedWindowAPI } from "happy-dom";
import { act } from "react";

import { useBeside } from "../../../src/client/hud/use-beside.ts";
import { draw, withPage } from "../page.ts";

withPage();

/** The stand-in browser's own way of being resized. */
declare const happyDOM: DetachedWindowAPI;

/** The widths of a phone and of a laptop, and the first that is wide. */
const NARROW = 390;
const WIDE = 1024;
const WIDE_FROM = 640;

/** Makes the screen a width, as turning a phone or dragging a window does. */
const resize = async (width: number): Promise<void> => {
  await act(() => {
    happyDOM.setViewport({ width });
  });
};

type Told = () => void;

/** Everything watching the stand-in screen below for a change. */
const watching = new Set<Told>();

/** A wide screen that keeps who is watching it, in place of the browser's. */
const watchedScreen = () => ({
  addEventListener: (_kind: string, told: Told): void => {
    watching.add(told);
  },
  matches: true,
  removeEventListener: (_kind: string, told: Told): void => {
    watching.delete(told);
  },
});

/** The browser's own way of asking about the screen, to put back after. */
let own: PropertyDescriptor | undefined;

/** A page that says where a panel would open on it. */
const Island = () => <output>{useBeside() ? "beside" : "over"}</output>;

describe("where a panel opens", () => {
  afterEach(async () => {
    await resize(WIDE);
    watching.clear();

    if (own) {
      Object.defineProperty(globalThis, "matchMedia", own);
      own = undefined;
    }
  });

  it("is beside the island on a wide screen", async () => {
    const within = await draw(<Island />);

    expect(within.textContent).toBe("beside");
  });

  it("is over the island on a narrow one", async () => {
    await resize(NARROW);
    const within = await draw(<Island />);

    expect(within.textContent).toBe("over");
  });

  it("is beside it from forty rem across, and not a pixel sooner", async () => {
    await resize(WIDE_FROM - 1);
    const under = await draw(<Island />);
    const sooner = under.textContent;
    await resize(WIDE_FROM);
    const at = await draw(<Island />);

    expect(sooner).toBe("over");
    expect(at.textContent).toBe("beside");
  });

  it("changes as the screen is made wider or narrower", async () => {
    // happy-dom takes a screen to have been narrow when it is first watched,
    // and tells of no change to narrow from there. So this begins narrow.
    await resize(NARROW);
    const within = await draw(<Island />);
    await resize(WIDE);
    const widened = within.textContent;
    await resize(NARROW);

    expect(widened).toBe("beside");
    expect(within.textContent).toBe("over");
  });

  it("stops watching the screen once the page is gone", async () => {
    own = Object.getOwnPropertyDescriptor(globalThis, "matchMedia");

    Object.defineProperty(globalThis, "matchMedia", {
      configurable: true,
      value: watchedScreen,
    });

    const within = await draw(<Island />);
    const watched = watching.size;
    await draw(null, within);

    expect(watched).toBe(1);
    expect(watching.size).toBe(0);
  });
});
