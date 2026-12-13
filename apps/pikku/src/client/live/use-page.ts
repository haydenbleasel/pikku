import { useEffect, useState } from "react";

/** How asking the server for a page's contents has gone so far. */
export type Loaded<T> =
  | { status: "loading" }
  | { status: "ready"; data: T }
  /** The server has no such thing. */
  | { status: "missing" }
  | { status: "failed" };

/** Asks once. Gives null if the server has no such thing. */
const ask = async <T>(url: string, signal: AbortSignal): Promise<T | null> => {
  const response = await fetch(url, { signal });

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`The server answered ${response.status}.`);
  }

  // SAFETY: this is our own server's answer. Each caller names the type the
  // server builds for the address it asks, from `src/world/pages.ts`.
  return (await response.json()) as T;
};

/** What the server last said, and what it was asked for. */
interface Heard<T> {
  what: string;
  loaded: Loaded<T>;
}

/**
 * Asks the server for what a page shows, and asks again every so often if
 * told to.
 *
 * What was last heard stays on the page while something else is asked for,
 * and if a later ask for the same thing fails. It does not stay when asking
 * for something else fails: yesterday's page is no answer to a request for
 * the day before. `what` names the thing asked for, where the address says
 * more than that, as one does that only changes to get past a cache.
 */
export const usePage = <T>(
  url: string,
  refreshMs: number | null = null,
  what: string = url
): Loaded<T> => {
  const [heard, setHeard] = useState<Heard<T>>({
    loaded: { status: "loading" },
    what,
  });

  useEffect(() => {
    const controller = new AbortController();
    // How many times this has been asked for, and the latest of those asks
    // whose answer is on the page.
    let asks = 0;
    let shown = 0;

    const load = async (): Promise<void> => {
      asks += 1;
      const asked = asks;

      try {
        const data = await ask<T>(url, controller.signal);

        // A slow answer can come in after the answer to a later ask. It is
        // the older of the two, so it is not put back over the newer.
        if (asked < shown) {
          return;
        }

        shown = asked;
        setHeard({
          loaded:
            data === null ? { status: "missing" } : { data, status: "ready" },
          what,
        });
      } catch {
        if (!controller.signal.aborted) {
          setHeard((current) =>
            current.what === what && current.loaded.status === "ready"
              ? current
              : { loaded: { status: "failed" }, what }
          );
        }
      }
    };

    load();

    const timer =
      refreshMs === null
        ? null
        : setInterval(() => {
            load();
          }, refreshMs);

    return () => {
      controller.abort();

      if (timer !== null) {
        clearInterval(timer);
      }
    };
  }, [url, refreshMs, what]);

  return heard.loaded;
};
