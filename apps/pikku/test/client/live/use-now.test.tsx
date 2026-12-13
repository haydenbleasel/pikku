import { afterEach, describe, expect, it } from "bun:test";

import { useNow } from "../../../src/client/live/use-now.ts";
import { draw, settle, withPage } from "../page.ts";

/** How often the page reads the time, in real milliseconds. */
const OFTEN = 20;

/** Long enough for a page that reads that often to have read again. */
const A_WHILE = 70;

/** A pace so slow that no test waits for it. */
const SELDOM = 60_000;

/** The time on the island, which a test moves on by hand. */
let time = 1000;

/** How many times the page has read it. */
let reads = 0;

const readTime = (): number => {
  reads += 1;

  return time;
};

interface ClockProps {
  everyMs: number;
}

/** A page with nothing on it but the time. */
const Clock = ({ everyMs }: ClockProps) => (
  <output>{useNow(readTime, everyMs)}</output>
);

withPage();

describe("the time on a page", () => {
  afterEach(() => {
    time = 1000;
    reads = 0;
  });

  it("is the island's time when the page is first drawn", async () => {
    const within = await draw(<Clock everyMs={SELDOM} />);

    expect(within.textContent).toBe("1000");
  });

  it("moves on between updates from the server", async () => {
    const within = await draw(<Clock everyMs={OFTEN} />);
    time = 2000;
    await settle(A_WHILE);

    expect(within.textContent).toBe("2000");
  });

  it("is as it was last read until it is read again", async () => {
    const within = await draw(<Clock everyMs={SELDOM} />);
    time = 2000;
    await settle(A_WHILE);

    expect(within.textContent).toBe("1000");
  });

  it("is read at a new pace when the page is handed one", async () => {
    const within = await draw(<Clock everyMs={SELDOM} />);
    await draw(<Clock everyMs={OFTEN} />, within);
    time = 3000;
    await settle(A_WHILE);

    expect(within.textContent).toBe("3000");
  });

  it("is no longer read at the pace it had before", async () => {
    const within = await draw(<Clock everyMs={OFTEN} />);
    await draw(<Clock everyMs={SELDOM} />, within);
    time = 3000;
    await settle(A_WHILE);

    expect(within.textContent).toBe("1000");
  });

  it("is not read once the page has been put away", async () => {
    const within = await draw(<Clock everyMs={OFTEN} />);
    await draw(null, within);
    const before = reads;
    await settle(A_WHILE);

    expect(within.textContent).toBe("");
    expect(reads).toBe(before);
  });
});
