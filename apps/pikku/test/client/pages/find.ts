/**
 * Ways to find something on the page as a visitor would: by what kind of
 * thing it is, and by what it says.
 */

const SPACES = /\s+/gu;

/** What something says, with each run of space and each line end as one space. */
export const wordsOf = (element: Element): string =>
  element.textContent.replaceAll(SPACES, " ").trim();

/**
 * The first thing on the page that a selector picks out, or the first of
 * them that says exactly the words given. Null if there is none.
 */
export const seek = (selector: string, words?: string): Element | null => {
  const all = [...document.querySelectorAll(selector)];

  return (
    all.find((each) => words === undefined || wordsOf(each) === words) ?? null
  );
};

/** The same, for something that has to be there. */
export const find = (selector: string, words?: string): Element => {
  const found = seek(selector, words);

  if (found === null) {
    throw new Error(
      `Nothing on the page is ${selector}${words === undefined ? "" : ` and says “${words}”`}.`
    );
  }

  return found;
};

/** What each thing a selector picks out says, in the order they come. */
export const wordsOfAll = (selector: string): string[] =>
  [...document.querySelectorAll(selector)].map(wordsOf);
