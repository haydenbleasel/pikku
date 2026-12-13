import { mock } from "bun:test";

import type { UseAgentOptions } from "agents/react";
import { act, useEffect, useState } from "react";

import { CLOCK_MESSAGE } from "../../src/world/viewer.ts";
import type { ClockMessage, ViewerState } from "../../src/world/viewer.ts";

/**
 * The viewer listens to the island over a WebSocket, through `useAgent` from
 * the Agents SDK. The tests have no island to listen to and must not open a
 * socket, so this takes that hook's place. It keeps what a page set it up
 * with, and lets a test play the server's part.
 *
 * The real hook takes the world's state out of what arrives and keeps it,
 * and hands every other message on. So here the two are sent apart.
 *
 * Importing this file is what puts it there, for every test that runs after.
 */

/** What the island sends as its state: a world, or null before it has one. */
type Sent = ViewerState | null;

/** What a page sets the hook up with, as the real one takes it. */
export type SetUp = UseAgentOptions<Sent>;

/** As much of what the real hook gives back as the viewer reads. */
interface Line {
  agent: string;
  name: string;
  /** The latest state the server sent. Undefined until it sends one. */
  state: Sent | undefined;
}

/** One page that is listening, and the way to tell it something. */
interface Listener {
  setUp: SetUp;
  hear: (state: Sent) => void;
}

const listeners = new Set<Listener>();

const useAgent = (setUp: SetUp): Line => {
  const [state, setState] = useState<Sent>();

  // Listed afresh each time the page is drawn, so that what is called is
  // what the page handed over last, as with the real hook.
  useEffect(() => {
    const listener: Listener = {
      hear: (next) => {
        setState(next);
        setUp.onStateUpdate?.(next, "server");
      },
      setUp,
    };

    listeners.add(listener);

    return () => {
      listeners.delete(listener);
    };
  });

  return { agent: setUp.agent, name: setUp.name ?? "default", state };
};

mock.module("agents/react", () => ({ useAgent }));

/** What each page now listening set the hook up with. */
export const listening = (): SetUp[] =>
  [...listeners].map((listener) => listener.setUp);

/** The server takes the connection. */
export const openLine = async (): Promise<void> => {
  await act(() => {
    for (const setUp of listening()) {
      setUp.onOpen?.(new Event("open"));
    }
  });
};

/** The connection drops, as when the island is restarted. */
export const closeLine = async (): Promise<void> => {
  await act(() => {
    for (const setUp of listening()) {
      setUp.onClose?.(new CloseEvent("close"));
    }
  });
};

/** The server sends the world's state, as it does on each change. */
export const sendState = async (state: Sent): Promise<void> => {
  await act(() => {
    for (const listener of listeners) {
      listener.hear(state);
    }
  });
};

/** The server sends anything else: words, or something that is not words. */
export const sendMessage = async (
  data: string | ArrayBuffer
): Promise<void> => {
  await act(() => {
    for (const setUp of listening()) {
      setUp.onMessage?.(new MessageEvent("message", { data }));
    }
  });
};

/** The server says what the time on the island is, as it does on connecting. */
export const sendClock = async (now: number): Promise<void> => {
  const message: ClockMessage = { now, type: CLOCK_MESSAGE };

  await sendMessage(JSON.stringify(message));
};
