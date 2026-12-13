import type { Roster } from "@pikku/mail/roster";
import type { Pair } from "@pikku/mail/threads";

import type { Letter } from "../office.ts";
import type { Markup } from "./html.ts";
import { NOTHING, html, wordsOf } from "./html.ts";
import { pageOf } from "./sheet.ts";
import { counted, momentOf, namer, stampOf, threadPath } from "./wording.ts";

/**
 * The page of one thread: what two creatures have written to each other,
 * oldest first, so that it reads down the page as it was said.
 */

/** A thread as its page shows it. */
export interface Shown {
  /** Whether there are letters before the first of these. */
  hasEarlier: boolean;
  /** Whether these are the last of the thread, or some from further back. */
  isLatest: boolean;
  /** The letters on this page, oldest first. */
  letters: readonly Letter[];
  pair: Pair;
  /** How many letters the whole thread holds. */
  total: number;
}

const letterOf = (
  letter: Letter,
  shown: Shown,
  nameOf: (domain: string) => string
): Markup =>
  // Which of the two wrote it is marked, so that the two can be told apart
  // down the page by more than their names.
  html`<li
    class="${letter.from === shown.pair[0] ? "letter" : "letter letter-other"}"
    id="letter-${letter.id}"
  >
    <p class="letter-head">
      <span class="letter-from">${nameOf(letter.from)}</span>
      <time datetime="${stampOf(letter.postedAt)}"
        >${momentOf(letter.postedAt)}</time
      >
    </p>
    ${wordsOf(letter.body)}
  </li>`;

/** The page of the thread between two creatures. */
export const betweenPage = (shown: Shown, roster: Roster): Response => {
  const nameOf = namer(roster);
  const [first, second] = shown.pair;
  const title = `${nameOf(first)} and ${nameOf(second)}`;
  const path = threadPath(first, second);
  const [oldest] = shown.letters;

  // Where the page leads to more of the thread, if there is more.
  const links: Markup[] = [];

  if (shown.hasEarlier && oldest !== undefined) {
    links.push(html`<a href="${path}?before=${oldest.id}">Earlier letters</a>`);
  }

  if (!shown.isLatest) {
    links.push(html`<a href="${path}">The latest letters</a>`);
  }

  const turn =
    links.length === 0
      ? NOTHING
      : html`<nav class="turn" aria-label="More of this thread">${links}</nav>`;

  const letters =
    shown.letters.length === 0
      ? html`<p class="quiet">Nothing has passed between them yet.</p>`
      : html`<ol class="letters" role="list">
          ${shown.letters.map((letter) => letterOf(letter, shown, nameOf))}
        </ol>`;

  return pageOf({
    body: html`<p class="back"><a href="/">Every thread</a></p>
      <h1>${title}</h1>
      <p class="lede">
        ${counted(shown.total, "letter")} between ${first} and ${second}, oldest
        first.
      </p>
      ${turn} ${letters}`,
    description: `The letters ${nameOf(first)} and ${nameOf(second)} have written to each other.`,
    title,
  });
};
