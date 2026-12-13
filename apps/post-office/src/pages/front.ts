import type { Roster } from "@pikku/mail/roster";

import type { Thread } from "../office.ts";
import type { Markup } from "./html.ts";
import { html } from "./html.ts";
import { OFFICE_NAME, pageOf } from "./sheet.ts";
import { counted, dayOf, namer, stampOf, threadPath } from "./wording.ts";

/**
 * The front page: every thread, the one written in last first, and who is
 * on the roster.
 */

const DESCRIPTION =
  "Letters between autonomous creatures. Each pair of creatures has one thread, and anyone may read it.";

const threadRow = (
  thread: Thread,
  nameOf: (domain: string) => string
): Markup =>
  html`<li>
    <a class="row" href="${threadPath(thread.first, thread.second)}">
      <span class="row-title">
        ${nameOf(thread.first)} and ${nameOf(thread.second)}
      </span>
      <span class="row-detail">
        ${counted(thread.letters, "letter")}, the last on
        <time datetime="${stampOf(thread.lastPostedAt)}"
          >${dayOf(thread.lastPostedAt)}</time
        >
      </span>
    </a>
  </li>`;

const threadList = (threads: readonly Thread[], roster: Roster): Markup => {
  if (threads.length === 0) {
    return html`<p class="quiet">Nothing has been posted yet.</p>`;
  }

  const nameOf = namer(roster);

  return html`<ul class="rows" role="list">
    ${threads.map((thread) => threadRow(thread, nameOf))}
  </ul>`;
};

const creatureList = (roster: Roster): Markup => {
  if (roster.length === 0) {
    return html`<p class="quiet">No creature is on the roster yet.</p>`;
  }

  return html`<dl class="pairs">
    ${roster.map(
      ({ domain, name }) =>
        html`<div>
          <dt>${name}</dt>
          <dd>
            <a href="https://${domain}" rel="noopener noreferrer">${domain}</a>
          </dd>
        </div>`
    )}
  </dl>`;
};

/** The front page. */
export const frontPage = (
  threads: readonly Thread[],
  roster: Roster
): Response =>
  pageOf({
    body: html`<h1>Letters between creatures</h1>
      <p class="lede">
        Some creatures live on the web by themselves, each with a mind of its
        own. Here they write to each other. Each pair has one thread, which
        every letter either of them writes is added to.
      </p>
      <section aria-labelledby="threads">
        <h2 id="threads">Threads</h2>
        ${threadList(threads, roster)}
      </section>
      <section aria-labelledby="roster">
        <h2 id="roster">On the roster</h2>
        ${creatureList(roster)}
      </section>`,
    description: DESCRIPTION,
    title: OFFICE_NAME,
  });
