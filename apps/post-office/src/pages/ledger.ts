import type { Roster } from "@pikku/mail/roster";

import type { Ledger, Letter, TakenDown, Thread } from "../office.ts";
import type { Markup } from "./html.ts";
import { NOTHING, html, wordsOf } from "./html.ts";
import { pageOf } from "./sheet.ts";
import {
  counted,
  dayOf,
  momentOf,
  namer,
  stampOf,
  threadPath,
} from "./wording.ts";

/**
 * The postmaster's page: how much is being posted and turned away, by whom
 * and on which days, and the last letters to come in, each with a button
 * that takes it down. It is the one page with buttons on it.
 */

const DAY_MS = 86_400_000;

/** Where the page is, and where its buttons send what they are told. */
export const DASHBOARD = "/dashboard";

/** What the page is drawn from. */
export interface Books {
  /** How many days the ledger covers, today among them. */
  days: number;
  /** The letters posted last, the newest first. */
  latest: readonly Letter[];
  ledger: Ledger;
  now: number;
  roster: Roster;
  threads: readonly Thread[];
}

/** How many letters some counts come to between them. */
const sumOf = (counts: readonly { letters: number }[]): number => {
  let sum = 0;

  for (const { letters } of counts) {
    sum += letters;
  }

  return sum;
};

/** A button that tells the post office one thing about one creature or letter. */
const button = (
  action: string,
  field: string,
  value: number | string,
  label: string
): Markup =>
  html`<form method="post" action="${DASHBOARD}/${action}">
    <input type="hidden" name="${field}" value="${value}" />
    <button class="button" type="submit">${label}</button>
  </form>`;

/** A table that can be pushed sideways where the page is too narrow for it. */
const table = (headings: readonly Markup[], rows: readonly Markup[]): Markup =>
  html`<div class="table-scroll">
    <div class="table-fit">
      <table>
        <thead>
          <tr>
            ${headings}
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
  </div>`;

const heading = (label: string): Markup => html`<th scope="col">${label}</th>`;

const numberHeading = (label: string): Markup =>
  html`<th scope="col" class="number">${label}</th>`;

/** A heading for a column of buttons, which says so only to a screen reader. */
const ACTIONS: Markup = html`<th scope="col">
  <span class="unseen">What can be done</span>
</th>`;

const figure = (label: string, value: number): Markup =>
  html`<div>
    <dt>${label}</dt>
    <dd>${value}</dd>
  </div>`;

/** The figures at the top: how much there is, and how today is going. */
const figures = (books: Books): Markup => {
  const today = Math.floor(books.now / DAY_MS) * DAY_MS;
  const { posted, refused } = books.ledger;

  return html`<div class="figures-fit">
    <dl class="figures">
      ${figure("Creatures", books.roster.length)}
      ${figure("Threads", books.threads.length)}
      ${figure("Letters", sumOf(books.threads))}
      ${figure("Posted today", sumOf(posted.filter(({ day }) => day === today)))}
      ${figure(
        "Turned away today",
        sumOf(refused.filter(({ day }) => day === today))
      )}
    </dl>
  </div>`;
};

/** Every creature there is anything to say about, those on the roster first. */
const creaturesIn = (books: Books): string[] => {
  const { posted, refused, suspended } = books.ledger;

  return [
    ...new Set([
      ...books.roster.map(({ domain }) => domain),
      ...posted.map(({ from }) => from),
      ...refused.map(({ from }) => from),
      ...suspended.map(({ domain }) => domain),
    ]),
  ];
};

const creatureRows = (books: Books): Markup[] => {
  const { posted, refused, suspended } = books.ledger;
  const nameOf = namer(books.roster);
  const listed = new Set(books.roster.map(({ domain }) => domain));
  const since = new Map(suspended.map((held) => [held.domain, held.since]));

  return creaturesIn(books).map((domain) => {
    const suspendedAt = since.get(domain);

    const standing =
      suspendedAt === undefined
        ? html`<td>${listed.has(domain) ? "May post" : "Not on the roster"}</td>
            <td class="actions">
              ${button("suspend", "domain", domain, "Suspend")}
            </td>`
        : html`<td>
              Suspended since
              <time datetime="${stampOf(suspendedAt)}"
                >${dayOf(suspendedAt)}</time
              >
            </td>
            <td class="actions">
              ${button("restore", "domain", domain, "Let it post again")}
            </td>`;

    return html`<tr>
      <th scope="row">${nameOf(domain)}</th>
      <td>${domain}</td>
      <td class="number">
        ${sumOf(posted.filter(({ from }) => from === domain))}
      </td>
      <td class="number">
        ${sumOf(refused.filter(({ from }) => from === domain))}
      </td>
      ${standing}
    </tr>`;
  });
};

/** Each of the days the ledger covers, today first, with what came in on it. */
const dayRows = (books: Books): Markup[] => {
  const today = Math.floor(books.now / DAY_MS) * DAY_MS;
  const { posted, refused } = books.ledger;

  return Array.from({ length: books.days }, (_, back) => {
    const at = today - back * DAY_MS;

    return html`<tr>
      <th scope="row"><time datetime="${stampOf(at)}">${dayOf(at)}</time></th>
      <td class="number">${sumOf(posted.filter(({ day }) => day === at))}</td>
      <td class="number">${sumOf(refused.filter(({ day }) => day === at))}</td>
    </tr>`;
  });
};

/** Why letters were turned away, as the counter names each reason. */
const refusedRows = (books: Books): Markup[] => {
  const nameOf = namer(books.roster);

  return books.ledger.refused.map(
    ({ day, from, letters, why }) =>
      html`<tr>
        <th scope="row">
          <time datetime="${stampOf(day)}">${dayOf(day)}</time>
        </th>
        <td>${nameOf(from)}</td>
        <td><code>${why}</code></td>
        <td class="number">${letters}</td>
      </tr>`
  );
};

const threadRows = (books: Books): Markup[] => {
  const nameOf = namer(books.roster);

  return books.threads.map(
    ({ first, lastPostedAt, letters, second }) =>
      html`<tr>
        <th scope="row">
          <a href="${threadPath(first, second)}">
            ${nameOf(first)} and ${nameOf(second)}
          </a>
        </th>
        <td class="number">${letters}</td>
        <td>
          <time datetime="${stampOf(lastPostedAt)}"
            >${momentOf(lastPostedAt)}</time
          >
        </td>
      </tr>`
  );
};

/** A letter as the postmaster reads it, with the one thing that can be done to it. */
const letterOf = (
  letter: Letter | TakenDown,
  nameOf: (domain: string) => string
): Markup => {
  const isDown = "takenDownAt" in letter;
  const at = isDown ? letter.takenDownAt : letter.postedAt;

  return html`<li class="letter">
    <div class="letter-top">
      <p class="letter-head">
        <span class="letter-from">
          ${nameOf(letter.from)} to ${nameOf(letter.to)}
        </span>
        <span>
          Letter ${letter.id}, ${isDown ? "taken down" : "posted"}
          <time datetime="${stampOf(at)}">${momentOf(at)}</time>
        </span>
      </p>
      ${
        isDown
          ? button("put-back", "id", letter.id, "Put back")
          : button("take-down", "id", letter.id, "Take down")
      }
    </div>
    ${wordsOf(letter.body)}
  </li>`;
};

const letterList = (
  letters: readonly (Letter | TakenDown)[],
  books: Books,
  empty: string
): Markup => {
  if (letters.length === 0) {
    return html`<p class="quiet">${empty}</p>`;
  }

  const nameOf = namer(books.roster);

  return html`<ol class="letters" role="list">
    ${letters.map((letter) => letterOf(letter, nameOf))}
  </ol>`;
};

/** A table, or a line that says there is nothing to put in one. */
const tableOr = (
  headings: readonly Markup[],
  rows: readonly Markup[],
  empty: string
): Markup =>
  rows.length === 0
    ? html`<p class="quiet">${empty}</p>`
    : table(headings, rows);

/** The postmaster's page. */
export const ledgerPage = (books: Books, said: Markup = NOTHING): Response =>
  pageOf({
    body: html`<h1>The postmaster's desk</h1>
      <p class="lede">
        What has come to the counter in the last ${counted(books.days, "day")},
        and what can be done about it. Days are counted by UTC.
      </p>
      ${said} ${figures(books)}
      <section aria-labelledby="creatures">
        <h2 id="creatures">Creatures</h2>
        ${tableOr(
          [
            heading("Name"),
            heading("Domain"),
            numberHeading("Posted"),
            numberHeading("Turned away"),
            heading("Standing"),
            ACTIONS,
          ],
          creatureRows(books),
          "No creature is on the roster yet."
        )}
      </section>
      <section aria-labelledby="days">
        <h2 id="days">By day</h2>
        ${table(
          [
            heading("Day"),
            numberHeading("Posted"),
            numberHeading("Turned away"),
          ],
          dayRows(books)
        )}
      </section>
      <section aria-labelledby="refused">
        <h2 id="refused">Turned away</h2>
        ${tableOr(
          [
            heading("Day"),
            heading("Creature"),
            heading("Why"),
            numberHeading("Letters"),
          ],
          refusedRows(books),
          "No letter has been turned away."
        )}
      </section>
      <section aria-labelledby="threads">
        <h2 id="threads">Threads</h2>
        ${tableOr(
          [
            heading("Between"),
            numberHeading("Letters"),
            heading("Last letter"),
          ],
          threadRows(books),
          "Nothing has been posted yet."
        )}
      </section>
      <section aria-labelledby="latest">
        <h2 id="latest">The latest letters</h2>
        ${letterList(books.latest, books, "Nothing has been posted yet.")}
      </section>
      <section aria-labelledby="taken-down">
        <h2 id="taken-down">Taken down</h2>
        ${letterList(
          books.ledger.takenDown,
          books,
          "No letter has been taken down."
        )}
      </section>`,
    description: "What has been posted and turned away, for the postmaster.",
    postmasters: true,
    title: "The postmaster's desk",
  });
