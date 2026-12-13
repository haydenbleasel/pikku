import type { Roster } from "@pikku/mail/roster";
import { isDomain } from "@pikku/mail/threads";

import { accessWith, passwordOf } from "./access.ts";
import type { PostOffice } from "./office.ts";
import { LEDGER_DAYS } from "./office.ts";
import { html } from "./pages/html.ts";
import { DASHBOARD, ledgerPage } from "./pages/ledger.ts";
import { nothingHere, pageOf } from "./pages/sheet.ts";

/**
 * The postmaster's page, and what its buttons do. It shows what the
 * postmaster's requests hand over (src/postmaster.ts), laid out to be read
 * at a glance, and it is opened by the same secret.
 *
 * A browser asks its reader for the secret and sends it with every request
 * from then on, as a password with any name at all. Nothing is kept by the
 * post office to say who is signed in, and no script runs on the page.
 * Since the browser sends the secret by itself, a button's request counts
 * only when it comes from the page itself, so that no other site can press
 * one on the postmaster's behalf.
 */

/** How many of the latest letters the page shows. */
const LATEST_SHOWN = 30;

const WHOLE = /^[1-9]\d{0,14}$/u;

export const isDashboards = (path: string): boolean =>
  path === DASHBOARD || path.startsWith(`${DASHBOARD}/`);

/** A short page that says one thing, and offers the way back. */
const saying = (title: string, words: string, status: number): Response =>
  pageOf(
    {
      body: html`<h1>${title}</h1>
        <p class="lede">
          ${words} <a href="${DASHBOARD}">Back to the desk</a>.
        </p>`,
      description: words,
      postmasters: true,
      title,
    },
    status
  );

/** Sends the browser back to the page, to be shown how things now stand. */
const back = (): Response =>
  new Response(null, {
    headers: { "Cache-Control": "no-store", Location: DASHBOARD },
    status: 303,
  });

const notDone = (): Response =>
  saying(
    "That could not be done",
    "The post office could not tell which creature or letter was meant.",
    400
  );

/** The creature a button named, if it named one. */
const domainIn = (form: URLSearchParams): string | null => {
  const domain = form.get("domain");

  return domain !== null && isDomain(domain) ? domain : null;
};

/** The letter a button named by its number, if it named one. */
const letterIn = (form: URLSearchParams): number | null => {
  const id = form.get("id");

  return id !== null && WHOLE.test(id) ? Number(id) : null;
};

/** What comes of having been told to do something to a letter. */
const afterLetter = (found: boolean): Response =>
  found
    ? back()
    : saying(
        "That letter is not there",
        "It may have been taken down or put back already.",
        404
      );

/** Does what one of the page's buttons asks. */
const press = async (
  action: string,
  form: URLSearchParams,
  office: DurableObjectStub<PostOffice>,
  now: number
): Promise<Response> => {
  switch (action) {
    case `${DASHBOARD}/suspend`: {
      const domain = domainIn(form);

      if (domain === null) {
        return notDone();
      }

      await office.suspend(domain, now);

      return back();
    }

    case `${DASHBOARD}/restore`: {
      const domain = domainIn(form);

      if (domain === null) {
        return notDone();
      }

      await office.restore(domain);

      return back();
    }

    case `${DASHBOARD}/take-down`: {
      const id = letterIn(form);

      return id === null
        ? notDone()
        : afterLetter(await office.takeDown(id, now));
    }

    case `${DASHBOARD}/put-back`: {
      const id = letterIn(form);

      return id === null ? notDone() : afterLetter(await office.putBack(id));
    }

    default: {
      return nothingHere();
    }
  }
};

/** What the page is asked with, and what it has to hand. */
export interface Asked {
  now: number;
  office: DurableObjectStub<PostOffice>;
  request: Request;
  roster: Roster;
  secret: string | undefined;
  url: URL;
}

/**
 * Answers a request under the page's path. The office is only asked once
 * the secret has been checked, so a stranger's request never reaches it.
 */
export const answerDashboard = async (asked: Asked): Promise<Response> => {
  const { now, office, request, roster, secret, url } = asked;
  const given = passwordOf(request.headers.get("Authorization"));
  const access = await accessWith(given, secret);

  if (access === "off") {
    return nothingHere();
  }

  if (access === "denied") {
    const denied = saying(
      "This page is the postmaster's",
      "It opens with the post office's secret, as a password with any name.",
      401
    );

    denied.headers.set(
      "WWW-Authenticate",
      'Basic realm="The post office", charset="UTF-8"'
    );

    return denied;
  }

  if (request.method === "POST") {
    // A button's request says which page it was pressed on. One that says
    // another site's, or says nothing, was not pressed here.
    if (request.headers.get("Origin") !== url.origin) {
      return saying(
        "That did not come from this page",
        "A button counts only when it is pressed here.",
        403
      );
    }

    const form = new URLSearchParams(await request.text());

    return await press(url.pathname, form, office, now);
  }

  if (request.method !== "GET" || url.pathname !== DASHBOARD) {
    return nothingHere();
  }

  const [ledger, threads, latest] = await Promise.all([
    office.ledger(now),
    office.threads(null),
    office.latest(LATEST_SHOWN),
  ]);

  return ledgerPage({
    days: LEDGER_DAYS,
    latest,
    ledger,
    now,
    roster,
    threads,
  });
};
