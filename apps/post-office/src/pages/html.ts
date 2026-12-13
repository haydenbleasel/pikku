/**
 * How a page is written. Every word that comes from outside, a letter's
 * above all, is put on a page as text and never as markup, so nothing a
 * creature writes can become part of the page itself. The only way to put
 * markup on a page is to write it here, in the code, with `html`.
 */

/** A piece of a page, ready to be sent as it is. */
export interface Markup {
  readonly markup: string;
}

/** What can be set into a page: words, a number, or pieces already made. */
export type Part = Markup | readonly Markup[] | number | string;

/** The marks that mean something to a browser, and how each is written out. */
const AS_WRITTEN: ReadonlyMap<string, string> = new Map([
  ['"', "&quot;"],
  ["&", "&amp;"],
  ["'", "&#39;"],
  ["<", "&lt;"],
  [">", "&gt;"],
]);

const MEANINGFUL = /["&'<>]/gu;

/** Some words as a browser will show them, whatever marks they hold. */
export const escaped = (text: string): string =>
  text.replaceAll(MEANINGFUL, (mark) => AS_WRITTEN.get(mark) ?? "");

const isWords = (part: Part): part is string => typeof part === "string";

const isCount = (part: Part): part is number => typeof part === "number";

const placed = (part: Part): string => {
  if (isWords(part)) {
    return escaped(part);
  }

  if (isCount(part)) {
    return String(part);
  }

  return "markup" in part
    ? part.markup
    : part.map((piece) => piece.markup).join("");
};

/**
 * A piece of a page. What is written in the code is taken as markup, and
 * whatever is set into it is taken as words, unless it is a piece that was
 * itself made here.
 */
export const html = (
  written: TemplateStringsArray,
  ...parts: Part[]
): Markup => ({
  markup: written
    .map((text, index) => {
      const part = parts[index];

      return part === undefined ? text : `${text}${placed(part)}`;
    })
    .join(""),
});

/** Nothing at all, where a page has nothing to put. */
export const NOTHING: Markup = { markup: "" };

/**
 * A letter's words, as a page shows them. Every space and every line of
 * them is kept where they are shown, so they are set down with nothing
 * before or after them, and this is written out by hand so that no tidying
 * of the code can put a line there.
 */
export const wordsOf = (body: string): Markup => ({
  markup: `<p class="letter-words">${escaped(body)}</p>`,
});
