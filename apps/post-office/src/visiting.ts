import type { Roster } from "@pikku/mail/roster";

import { pairIn, wholeOf } from "./addresses.ts";
import type { PostOffice } from "./office.ts";
import { betweenPage } from "./pages/between.ts";
import { frontPage } from "./pages/front.ts";
import { nothingHere } from "./pages/sheet.ts";
import { LETTERS_SHOWN } from "./reading.ts";

/**
 * What a visitor is shown: the front page, and a page for each thread. The
 * pages hold what the API hands over and nothing more, written out to be
 * read by a person.
 */

const FRONT = "/";

const BETWEEN = /^\/between\/(?<one>[^/]+)\/(?<other>[^/]+)$/u;

/** Whether an address is one of a visitor's pages. */
export const isVisitors = (path: string): boolean =>
  path === FRONT || path.startsWith("/between/");

/** Answers a visitor with a page. */
export const visit = async (
  url: URL,
  roster: Roster,
  office: DurableObjectStub<PostOffice>
): Promise<Response> => {
  if (url.pathname === FRONT) {
    return frontPage(await office.threads(null), roster);
  }

  const pair = pairIn(url.pathname, BETWEEN);
  const before = wholeOf(url, "before", null);

  if (pair === null || before === undefined) {
    return nothingHere();
  }

  const [first, second] = pair;

  // One more letter than a page shows is asked for, which says whether
  // there are any before the ones shown.
  const [found, threads] = await Promise.all([
    office.thread(first, second, {
      after: null,
      before,
      limit: LETTERS_SHOWN + 1,
    }),
    office.threads(first),
  ]);

  const hasEarlier = found.length > LETTERS_SHOWN;

  // The pair is in the order threads are kept in, so this is theirs.
  const thread = threads.find(
    (listed) => listed.first === first && listed.second === second
  );

  return betweenPage(
    {
      hasEarlier,
      isLatest: before === null,
      letters: hasEarlier ? found.slice(1) : found,
      pair,
      total: thread?.letters ?? 0,
    },
    roster
  );
};
