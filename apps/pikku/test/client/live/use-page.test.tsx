import { afterEach, describe, expect, it } from "bun:test";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";

import type { Loaded } from "../../../src/client/live/use-page.ts";
import { usePage } from "../../../src/client/live/use-page.ts";
import { asked, draw, serve, settle, withPage } from "../page.ts";

/** How often a page that keeps up asks again, in real milliseconds. */
const OFTEN = 20;

/** Long enough for a page that asks that often to have asked again. */
const A_WHILE = 70;

/** How long a slow server takes to answer, which is less than a while. */
const SLOW = 30;

/** What the test's server keeps at an address: how high the tide is. */
interface Tide {
  height: number;
}

/** What the hook gave each time the page was drawn, latest last. */
const seen: Loaded<Tide>[] = [];

interface ReaderProps {
  url: string;
  refreshMs?: number | null;
  /** What is asked for, where the address says more than that. */
  what?: string;
}

/** A page with nothing on it, which asks for the tide. */
const Reader = ({ url, refreshMs, what }: ReaderProps): null => {
  seen.push(usePage<Tide>(url, refreshMs, what));

  return null;
};

/** The server's answer with something in it. */
const sending = (tide: Tide): Response => Response.json(tide);

/** An answer that never comes: a race with nobody in it is never won. */
const never = (): Promise<Response> => Promise.race<Response>([]);

/** The server's answer when it has nothing to give, and why. */
const refusing = (status: number): Response => new Response(null, { status });

/** How each asking went, as the page was told it, in order. */
const statuses = (): string[] => seen.map((loaded) => loaded.status);

withPage();

describe("a page that asks the server for what it shows", () => {
  afterEach(() => {
    seen.length = 0;
  });

  it("is loading until the server answers", async () => {
    serve(async () => {
      await wait(SLOW);

      return sending({ height: 2 });
    });

    await draw(<Reader url="/api/tide" />);
    const before = seen.at(-1);
    await settle(A_WHILE);

    expect(before).toStrictEqual({ status: "loading" });
    expect(seen.at(-1)).toStrictEqual({ data: { height: 2 }, status: "ready" });
  });

  it("asks the address it was given, once, unless told to keep up", async () => {
    serve(() => sending({ height: 2 }));

    await draw(<Reader url="/api/tide" />);
    await settle(A_WHILE);

    expect(asked.map((request) => request.url)).toStrictEqual([
      "http://localhost/api/tide",
    ]);
  });

  it("says so when the server has no such thing", async () => {
    serve(() => refusing(404));

    await draw(<Reader url="/api/tide" />);
    await settle();

    expect(seen.at(-1)).toStrictEqual({ status: "missing" });
  });

  it("has failed when the server answers with trouble of its own", async () => {
    serve(() => refusing(500));

    await draw(<Reader url="/api/tide" />);
    await settle();

    expect(seen.at(-1)).toStrictEqual({ status: "failed" });
  });

  it("has failed when the server cannot be reached", async () => {
    serve(() => {
      throw new Error("The line is down.");
    });

    await draw(<Reader url="/api/tide" />);
    await settle();

    expect(seen.at(-1)).toStrictEqual({ status: "failed" });
  });

  it("asks again every so often when told to, and shows what is new", async () => {
    serve(() => sending({ height: asked.length }));

    await draw(<Reader refreshMs={OFTEN} url="/api/tide" />);
    await settle(A_WHILE);
    const latest = seen.at(-1);

    expect(asked.length).toBeGreaterThan(1);
    expect(latest).toStrictEqual({
      data: { height: asked.length },
      status: "ready",
    });
  });

  it("does not put a slow answer back over the answer to a later asking", async () => {
    const later = new EventTarget();

    serve(async () => {
      const asking = asked.length;

      // Nothing after the second asking is answered, so that the last
      // answer to come in is the one the page is left with.
      if (asking > 2) {
        return await never();
      }

      if (asking === 2) {
        later.dispatchEvent(new Event("asked"));
      } else {
        // The first asking is answered a while after the second.
        await once(later, "asked");
        await wait(SLOW);
      }

      return sending({ height: asking });
    });

    await draw(<Reader refreshMs={OFTEN} url="/api/tide" />);
    await settle(A_WHILE + SLOW);

    expect(asked.length).toBeGreaterThan(2);
    expect(seen.at(-1)).toStrictEqual({ data: { height: 2 }, status: "ready" });
  });

  it("keeps what it last heard when a later asking fails", async () => {
    serve(() => (asked.length === 1 ? sending({ height: 2 }) : refusing(500)));

    await draw(<Reader refreshMs={OFTEN} url="/api/tide" />);
    await settle(A_WHILE);

    expect(asked.length).toBeGreaterThan(1);
    expect(seen.at(-1)).toStrictEqual({ data: { height: 2 }, status: "ready" });
  });

  it("asks afresh when it is given another address", async () => {
    serve((request) =>
      sending({ height: request.url.endsWith("/api/tide/cove") ? 5 : 2 })
    );

    const within = await draw(<Reader url="/api/tide" />);
    await settle();
    await draw(<Reader url="/api/tide/cove" />, within);
    await settle();

    expect(asked.map((request) => request.url)).toStrictEqual([
      "http://localhost/api/tide",
      "http://localhost/api/tide/cove",
    ]);
    expect(seen.at(-1)).toStrictEqual({ data: { height: 5 }, status: "ready" });
  });

  it("shows what it last heard while it asks for something else", async () => {
    serve((request) =>
      request.url.endsWith("/api/tide") ? sending({ height: 2 }) : never()
    );

    const within = await draw(<Reader url="/api/tide" />);
    await settle();
    await draw(<Reader url="/api/tide/cove" />, within);
    await settle();

    expect(seen.at(-1)).toStrictEqual({ data: { height: 2 }, status: "ready" });
  });

  it("does not pass off what it last heard as something else that could not be asked for", async () => {
    serve((request) =>
      request.url.endsWith("/api/tide") ? sending({ height: 2 }) : refusing(500)
    );

    const within = await draw(<Reader url="/api/tide" />);
    await settle();
    await draw(<Reader url="/api/tide/cove" />, within);
    await settle();

    expect(seen.at(-1)).toStrictEqual({ status: "failed" });
  });

  it("keeps what it last heard of the same thing, asked for at another address", async () => {
    serve(() => (asked.length === 1 ? sending({ height: 2 }) : refusing(500)));

    const within = await draw(
      <Reader url="/api/tide?again=0" what="/api/tide" />
    );

    await settle();
    await draw(<Reader url="/api/tide?again=1" what="/api/tide" />, within);
    await settle();

    expect(asked.map((request) => request.url)).toStrictEqual([
      "http://localhost/api/tide?again=0",
      "http://localhost/api/tide?again=1",
    ]);
    expect(seen.at(-1)).toStrictEqual({ data: { height: 2 }, status: "ready" });
  });

  it("stops asking once the page has been put away", async () => {
    serve(() => sending({ height: 2 }));

    const within = await draw(<Reader refreshMs={OFTEN} url="/api/tide" />);
    await settle(A_WHILE);
    await draw(null, within);
    const before = asked.length;
    await settle(A_WHILE);

    expect(asked).toHaveLength(before);
  });

  it("gives up on an asking that is still out when the page is put away", async () => {
    const out: AbortSignal[] = [];
    serve((request) => {
      out.push(request.signal);

      return never();
    });

    const within = await draw(<Reader url="/api/tide" />);
    const whileOpen = out.map((signal) => signal.aborted);
    await draw(null, within);

    expect(whileOpen).toStrictEqual([false]);
    expect(out.map((signal) => signal.aborted)).toStrictEqual([true]);
  });

  it("does not call an asking it gave up on a failure", async () => {
    const givenUp: string[] = [];
    serve(async (request) => {
      if (request.url.endsWith("/api/tide/cove")) {
        await wait(SLOW);

        return sending({ height: 5 });
      }

      // As a browser does, this fails once the page has given up on it.
      await once(request.signal, "abort");
      givenUp.push(request.url);

      throw new Error("The page gave up.");
    });

    const within = await draw(<Reader url="/api/tide" />);
    await draw(<Reader url="/api/tide/cove" />, within);
    await settle(A_WHILE);

    expect(givenUp).toStrictEqual(["http://localhost/api/tide"]);
    expect(statuses()).not.toContain("failed");
    expect(seen.at(-1)).toStrictEqual({ data: { height: 5 }, status: "ready" });
  });
});
