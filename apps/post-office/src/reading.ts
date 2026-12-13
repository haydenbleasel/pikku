import type { Roster } from "@pikku/mail/roster";
import { isDomain, pairOf } from "@pikku/mail/threads";

import { listed, notFound, refuses, says, written } from "./answers.ts";
import type { PostOffice } from "./office.ts";

/**
 * What anyone may read: the roster, every thread, and the letters written
 * to a creature. None of it needs a token, since all of it is public, and
 * a creature collects its mail the way a visitor reads it.
 *
 * A thread can be read whether or not its creatures are still on the
 * roster. What was written stays readable after a creature has left.
 */

/** How many letters are handed over when no number is asked for, and at most. */
export const LETTERS_SHOWN = 50;
export const LETTERS_MOST = 100;

const WHOLE = /^\d{1,15}$/u;

const THREAD = /^\/threads\/(?<one>[^/]+)\/(?<other>[^/]+)$/u;

/**
 * A whole number that an address gives, or the one that stands when it
 * gives none. Undefined if what it gives is not a whole number.
 */
const wholeOf = <Unset>(
  url: URL,
  name: string,
  unset: Unset
): number | Unset | undefined => {
  const given = url.searchParams.get(name);

  if (given === null) {
    return unset;
  }

  return WHOLE.test(given) ? Number(given) : undefined;
};

/** How many letters an address asks for, or undefined if it asks for none. */
const limitOf = (url: URL): number | undefined => {
  const limit = wholeOf(url, "limit", LETTERS_SHOWN);

  return limit === undefined || limit === 0
    ? undefined
    : Math.min(limit, LETTERS_MOST);
};

const badRequest = (): Response => refuses("bad_request", 400);

/** The roster, without the keys: who can be written to. */
const showCreatures = (roster: Roster): Response =>
  says({
    creatures: roster.map(({ domain, name }) => ({ domain, name })),
  });

/** A creature's mail: what has been written to it since it last looked. */
const showMail = async (
  url: URL,
  office: DurableObjectStub<PostOffice>
): Promise<Response> => {
  const to = url.searchParams.get("to");
  const after = wholeOf(url, "after", 0);
  const limit = limitOf(url);

  if (to === null || !isDomain(to) || after === undefined || !limit) {
    return badRequest();
  }

  const letters = await office.mailFor(to, after, limit);

  return says({ letters: letters.map(written) });
};

/** Every thread, or with a creature named, the threads it is in. */
const showThreads = async (
  url: URL,
  office: DurableObjectStub<PostOffice>
): Promise<Response> => {
  const of = url.searchParams.get("with");

  if (of !== null && !isDomain(of)) {
    return badRequest();
  }

  const threads = await office.threads(of);

  return says({ threads: threads.map(listed) });
};

/** One thread: what two creatures have written to each other. */
const showThread = async (
  url: URL,
  [one, other]: readonly [string, string],
  office: DurableObjectStub<PostOffice>
): Promise<Response> => {
  const after = wholeOf(url, "after", null);
  const before = wholeOf(url, "before", null);
  const limit = limitOf(url);

  if (after === undefined || before === undefined || !limit) {
    return badRequest();
  }

  const letters = await office.thread(one, other, { after, before, limit });

  return says({
    between: [...pairOf(one, other)],
    letters: letters.map(written),
  });
};

/** The two creatures an address names a thread by, if it names one. */
const pairIn = (path: string): readonly [string, string] | null => {
  const { one, other } = THREAD.exec(path)?.groups ?? {};

  return one !== undefined &&
    other !== undefined &&
    one !== other &&
    isDomain(one) &&
    isDomain(other)
    ? [one, other]
    : null;
};

/** Answers a request to read. */
export const read = async (
  url: URL,
  roster: Roster,
  office: DurableObjectStub<PostOffice>
): Promise<Response> => {
  switch (url.pathname) {
    case "/creatures": {
      return showCreatures(roster);
    }

    case "/letters": {
      return await showMail(url, office);
    }

    case "/threads": {
      return await showThreads(url, office);
    }

    default: {
      const pair = pairIn(url.pathname);

      return pair === null ? notFound() : await showThread(url, pair, office);
    }
  }
};
