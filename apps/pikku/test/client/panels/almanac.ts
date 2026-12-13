import { serve } from "../page.ts";

/**
 * What the tests of the almanac's pages share: a server that answers as the
 * world's does, and ways to find what a visitor would read.
 */

/** The address a request was made to, as the page wrote it. */
export const addressOf = (request: Request): string => {
  const { pathname, search } = new URL(request.url);

  return `${pathname}${search}`;
};

/** The server's answer with a page in it. */
export const sending = <Page>(page: Page): Response => Response.json(page);

/** The server's answer when it has nothing to send but why. */
export const refusing = (status: number): Response =>
  new Response(null, { status });

/**
 * An answer that never comes. A race with nobody in it is never won, so
 * whoever waits on this goes on waiting.
 */
export const never = (): Promise<Response> => Promise.race<Response>([]);

/**
 * Has the server keep a page at each address given. Asked for anything
 * else, it answers that it has no such thing.
 */
export const keep = <Page>(pages: ReadonlyMap<string, Page>): void => {
  serve((request) => {
    const page = pages.get(addressOf(request));

    return page === undefined ? refusing(404) : sending(page);
  });
};

/** Has the server asked, and never answer. */
export const keepWaiting = (): void => {
  serve(never);
};

/** Has the server answer everything with trouble of its own. */
export const keepFailing = (): void => {
  serve(() => refusing(500));
};

/** What each thing of a kind says, in the order they come on the page. */
export const said = (within: Element, kind: string): string[] =>
  [...within.querySelectorAll(kind)].map((each) => each.textContent ?? "");

/**
 * What on the page goes by an id, as a label or a heading is pointed to. An
 * id that React made up is no name a `#` could find.
 */
export const named = (id: string | null): Element | null =>
  id === null ? null : document.querySelector(`[id="${id}"]`);

/** A button, by the words on it. */
export const button = (within: Element, words: string): HTMLButtonElement => {
  const found = [...within.querySelectorAll("button")].find(
    (each) => each.textContent === words
  );

  if (found === undefined) {
    throw new Error(`No button says “${words}”.`);
  }

  return found;
};

/** A part of a page, by the words of the heading it goes under. */
export const part = (within: Element, heading: string): HTMLElement => {
  for (const section of within.querySelectorAll("section")) {
    const id = section.getAttribute("aria-labelledby");

    if (named(id)?.textContent === heading) {
      return section;
    }
  }

  throw new Error(`No part of the page is headed “${heading}”.`);
};
