import { afterEach, beforeEach } from "bun:test";

/**
 * The form a visitor leaves something with waits on Cloudflare's check that
 * they are a person, which is a script from Cloudflare. No test fetches it.
 * What that script would put on the page is stood in for here, by a check
 * that every visitor passes at once.
 */

/** The proof of a person that the stand-in hands over. */
export const PROOF = "a test's proof of a person";

/** Where Cloudflare's script comes from, to find the page's link to it. */
const FROM_CLOUDFLARE = 'script[src^="https://challenges.cloudflare.com/"]';

/** The checks that are on the page at the moment, by the names they go by. */
const shown = new Set<string>();

/**
 * Has every visitor pass the check for each test of a file, and takes the
 * check off the page again after it. Call it once, at the top of the file.
 */
export const withPerson = (): void => {
  beforeEach(() => {
    window.turnstile = {
      remove: (widget) => {
        shown.delete(widget);
      },
      render: (_element, options) => {
        const widget = `a test's check, number ${shown.size + 1}`;
        shown.add(widget);
        options.callback(PROOF);

        return widget;
      },
    };
  });

  afterEach(() => {
    Reflect.deleteProperty(window, "turnstile");
    shown.clear();

    for (const script of document.head.querySelectorAll(FROM_CLOUDFLARE)) {
      script.remove();
    }
  });
};
