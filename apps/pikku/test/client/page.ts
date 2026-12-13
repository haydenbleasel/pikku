import { afterAll, afterEach, beforeAll } from "bun:test";
import { setTimeout as wait } from "node:timers/promises";

import { act } from "react";
import type { ReactNode } from "react";
import type { Root } from "react-dom/client";

import { closeWindow, openWindow } from "./window.ts";

/**
 * What the tests of the viewer's components and hooks draw on: a page in a
 * stand-in browser, with React drawing to it as it does for a visitor.
 *
 * React's code for the page looks for a browser once, when it is first
 * loaded, and handles what is typed differently ever after if it finds none.
 * So it is loaded here, by `draw`, once the window is in place, and a test
 * never imports `react-dom/client` itself.
 */

/** What has been drawn on, and the root React draws on it with. */
const roots = new Map<HTMLElement, Root>();

/** What a test's page answers a request with, in place of the network. */
export type Serve = (request: Request) => Response | Promise<Response>;

const refuse: Serve = (request) => {
  throw new Error(`A test reached for the network: ${request.url}`);
};

let serving: Serve = refuse;

/** Every request the page has made since the test began, oldest first. */
export const asked: Request[] = [];

/**
 * Has the page's requests answered by a stand-in until the test ends. With
 * none, a request fails: no test reaches the network.
 */
export const serve = (answer: Serve): void => {
  serving = answer;
};

const fetchInstead = async (
  input: RequestInfo | URL,
  init?: RequestInit
): Promise<Response> => {
  // An address may be given as a path, which is one on this page's site.
  const request =
    input instanceof Request
      ? new Request(input, init)
      : new Request(new URL(input, location.href), init);

  asked.push(request.clone());

  return await serving(request);
};

/**
 * Sets a page up for the tests of one file, and takes it down after them.
 * Call it once, at the top of the file, outside any `describe`.
 */
export const withPage = (): void => {
  beforeAll(() => {
    openWindow();
    Object.assign(globalThis, { fetch: fetchInstead });
  });

  afterEach(async () => {
    await act(() => {
      for (const root of roots.values()) {
        root.unmount();
      }
    });

    roots.clear();
    document.body.replaceChildren();
    asked.length = 0;
    serving = refuse;
  });

  afterAll(closeWindow);
};

/**
 * Draws something on the page, and gives back what it was drawn in. Given
 * that back again, it draws there afresh, as when a component is handed
 * something new.
 */
export const draw = async (
  node: ReactNode,
  on?: HTMLElement
): Promise<HTMLElement> => {
  const { createRoot } = await import("react-dom/client");
  const within = on ?? document.createElement("div");
  const root = roots.get(within) ?? createRoot(within);

  if (!roots.has(within)) {
    document.body.append(within);
    roots.set(within, root);
  }

  await act(() => {
    root.render(node);
  });

  return within;
};

/** Presses a button or a link, as a visitor would. */
export const press = async (element: Element): Promise<void> => {
  await act(() => {
    element.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true })
    );
  });
};

/** Presses a key, with the page or something on it in focus. */
export const key = async (
  name: string,
  on: EventTarget = document
): Promise<void> => {
  await act(() => {
    on.dispatchEvent(
      new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        key: name,
      })
    );
  });
};

/** Types into a field, in place of whatever was in it. */
export const type = async (
  field: HTMLInputElement | HTMLTextAreaElement,
  text: string
): Promise<void> => {
  // React watches a field through its own `value`, so the text is put in
  // past that, as the browser does when a visitor types.
  const own = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(field),
    "value"
  );

  await act(() => {
    own?.set?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
};

/** Lets time go by, and what was waiting on it, with the page keeping up. */
export const settle = async (ms = 0): Promise<void> => {
  await act(async () => {
    await wait(ms);
  });
};
