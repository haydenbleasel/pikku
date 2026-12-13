import { afterEach, describe, expect, it, spyOn } from "bun:test";

import { act } from "react";

import { isForBrowser, usePanel } from "../../../src/client/hud/use-panel.ts";
import type { PanelId } from "../../../src/client/routes.ts";
import { draw, press, withPage } from "../page.ts";
import { click, worded } from "./on-the-page.ts";

withPage();

interface IslandProps {
  /** The panel the address the page was opened at is for, if any. */
  opened: PanelId | null;
}

/** The island's page, saying which panel is open over it. */
const Island = ({ opened }: IslandProps) => {
  const [panel, show] = usePanel(opened);

  return (
    <>
      <output>{panel ?? "none"}</output>
      <button
        onClick={() => {
          show("gifts");
        }}
        type="button"
      >
        Open the gifts
      </button>
      <button
        onClick={() => {
          show(null);
        }}
        type="button"
      >
        Shut the panel
      </button>
    </>
  );
};

/** Whether each click on the link below was the browser's to deal with. */
const left: boolean[] = [];

/** A link to a panel, which says whose each click on it is. */
const Way = () => (
  <a
    href="/diary"
    onClick={(event) => {
      left.push(isForBrowser(event));
      event.preventDefault();
    }}
  >
    Diary
  </a>
);

/** Goes back a page or forward one, as the browser's own buttons do. */
const go = async (way: "back" | "forward"): Promise<void> => {
  await act(() => {
    window.history[way]();
  });
};

/** Which panel the page says is open. */
const open = (within: ParentNode): string | undefined =>
  within.querySelector("output")?.textContent;

describe("the panel that is open over the island", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("is the one the page was opened at the address of", async () => {
    const diary = await draw(<Island opened="diary" />);
    const island = await draw(<Island opened={null} />);

    expect(open(diary)).toBe("diary");
    expect(open(island)).toBe("none");
  });

  it("changes the address when a panel is opened, without leaving the page", async () => {
    const within = await draw(<Island opened={null} />);
    const pages = window.history.length;
    await press(worded(within, "button", "Open the gifts"));

    expect(open(within)).toBe("gifts");
    expect(window.location.pathname).toBe("/gifts");
    expect(window.history.length).toBe(pages + 1);
  });

  it("goes back to the island's own address when the panel is shut", async () => {
    window.history.replaceState(null, "", "/diary");
    const within = await draw(<Island opened="diary" />);
    await press(worded(within, "button", "Shut the panel"));

    expect(open(within)).toBe("none");
    expect(window.location.pathname).toBe("/");
  });

  it("is shut by the browser's back button, and opened again by going forward", async () => {
    const within = await draw(<Island opened={null} />);
    await press(worded(within, "button", "Open the gifts"));
    await go("back");
    const back = [open(within), window.location.pathname];
    await go("forward");

    expect(back).toStrictEqual(["none", "/"]);
    expect(open(within)).toBe("gifts");
    expect(window.location.pathname).toBe("/gifts");
  });

  it("stops following the address once the page is gone", async () => {
    const stopped = spyOn(window, "removeEventListener");
    const within = await draw(<Island opened={null} />);
    await draw(null, within);
    const followed = stopped.mock.calls.map(([kind]) => kind);
    stopped.mockRestore();

    expect(followed).toContain("popstate");
  });
});

describe("a click on a link to a panel", () => {
  afterEach(() => {
    left.length = 0;
  });

  it("opens the panel here when it is a plain click", async () => {
    const within = await draw(<Way />);
    await click(worded(within, "a", "Diary"));

    expect(left).toStrictEqual([false]);
  });

  it("is the browser's when it asks for a new tab or window", async () => {
    const within = await draw(<Way />);
    const link = worded(within, "a", "Diary");
    await click(link, { metaKey: true });
    await click(link, { ctrlKey: true });
    await click(link, { shiftKey: true });
    await click(link, { button: 1 });

    expect(left).toStrictEqual([true, true, true, true]);
  });
});
