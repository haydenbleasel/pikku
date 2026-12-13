import type { JsonObject } from "@pikku/mail/json";

import type { Ledger, Letter, Thread } from "./office.ts";

/**
 * How the post office says things. Every answer is JSON, and none is to be
 * kept by whoever passes it on: a letter that is taken down is gone from
 * the next answer.
 */

const FRESH = { "Cache-Control": "no-store" };

/** An answer with something in it. */
export const says = (data: JsonObject, status = 200): Response =>
  Response.json(data, { headers: FRESH, status });

/** An answer that only says why not, by a short name for the reason. */
export const refuses = (error: string, status: number): Response =>
  says({ error }, status);

export const notFound = (): Response => refuses("not_found", 404);

const when = (at: number): string => new Date(at).toISOString();

/** A letter as it is read back. */
export const written = (letter: Letter) => ({
  body: letter.body,
  from: letter.from,
  id: letter.id,
  posted_at: when(letter.postedAt),
  to: letter.to,
});

/** A thread as it is listed. */
export const listed = (thread: Thread) => ({
  between: [thread.first, thread.second],
  last_posted_at: when(thread.lastPostedAt),
  letters: thread.letters,
});

/** What the postmaster is shown, as it is written out. */
export const shown = (ledger: Ledger) => ({
  posted: ledger.posted.map(({ day, from, letters }) => ({
    day: when(day),
    from,
    letters,
  })),
  refused: ledger.refused.map(({ day, from, letters, why }) => ({
    day: when(day),
    from,
    letters,
    why,
  })),
  suspended: ledger.suspended.map(({ domain, since }) => ({
    domain,
    since: when(since),
  })),
  taken_down: ledger.takenDown.map(({ body, from, id, takenDownAt, to }) => ({
    body,
    from,
    id,
    taken_down_at: when(takenDownAt),
    to,
  })),
});
