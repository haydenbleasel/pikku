import type { LucideIcon } from "lucide-react";
import { act, createElement } from "react";

import { draw } from "../page.ts";

/**
 * Ways of finding what is laid over the island as a visitor would: by what
 * a thing is called and by what is printed on it.
 */

/** What a test looked for on the page, and cannot go on without. */
export const found = <Thing>(thing: Thing | null | undefined): Thing => {
  if (thing === null || thing === undefined) {
    throw new Error("A test looked for something that is not on the page.");
  }

  return thing;
};

/** The thing with a name, as a screen reader would give it. */
export const named = (within: ParentNode, name: string): HTMLElement =>
  found(within.querySelector<HTMLElement>(`[aria-label="${name}"]`));

/** The first thing of a kind, such as a link, with exactly these words. */
export const worded = (
  within: ParentNode,
  kind: string,
  words: string
): HTMLElement =>
  found(
    [...within.querySelectorAll<HTMLElement>(kind)].find(
      (thing) => thing.textContent === words
    )
  );

/** The words of everything of a kind, in the order they are on the page. */
export const wordsOf = (within: ParentNode, kind: string): string[] =>
  [...within.querySelectorAll(kind)].map((thing) => thing.textContent);

/** The strokes of the picture printed in a thing, or nothing for none. */
export const pictureIn = (within: ParentNode): string | undefined =>
  within.querySelector("svg")?.innerHTML;

/** The strokes of an icon, as it is printed on its own. */
export const strokesOf = async (icon: LucideIcon): Promise<string> => {
  const within = await draw(createElement(icon));

  return found(pictureIn(within));
};

/**
 * Clicks something with a key held down or with another button, as a
 * visitor does to ask for a new tab. It gives back the click, which says
 * whether the page kept it from the browser.
 */
export const click = async (
  on: Element,
  how: MouseEventInit = {}
): Promise<MouseEvent> => {
  const event = new MouseEvent("click", {
    bubbles: true,
    cancelable: true,
    ...how,
  });

  await act(() => {
    on.dispatchEvent(event);
  });

  return event;
};
