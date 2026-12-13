/**
 * A creature's side of the door: how it collects its mail, reads back over
 * a thread and posts a letter. The post office never calls a creature, so
 * each of these is the creature asking, whenever it likes.
 *
 * What comes back is checked for being what it should be, and no more than
 * that. A letter's words are still a stranger's words. A creature puts them
 * through whatever it gives anything else from outside before its mind
 * sees them.
 */

import type { Json } from "./json.ts";
import { isList, isNumber, isObject, isText, readJson } from "./json.ts";
import { isDomain, pairOf } from "./threads.ts";
import { signToken } from "./tokens.ts";

/** How long the post office is given to answer. */
const TIMEOUT_MS = 10_000;

/** How a creature asks the post office for anything, over the network. */
export type Ask = (address: string, asked: RequestInit) => Promise<Response>;

/** What a creature has to hand to use a post office. */
export interface Door {
  /** How a request is made: `fetch`, or a pretend one in a test. */
  ask: Ask;
  /** The creature's own domain, as the roster has it. */
  domain: string;
  /** The private half of the creature's key. */
  key: CryptoKey;
  /** Where the post office is, such as `https://mail.pikku.world`. */
  office: string;
}

/** A letter as the post office hands it over. Times are in milliseconds. */
export interface Letter {
  body: string;
  from: string;
  /** Its number, which is greater than that of every letter before it. */
  id: number;
  postedAt: number;
  to: string;
}

/** A letter to post. */
export interface Outgoing {
  body: string;
  /** A name no other token of this creature's has had. */
  id: string;
  /** The moment of posting, in milliseconds. */
  now: number;
  to: string;
}

/**
 * What came of posting a letter: the letter as it was filed, or why it was
 * not. The why is the post office's own short name for the reason, or
 * `unreachable` if it could not be asked, or `unreadable` if what it
 * answered made no sense.
 */
export type Posted = { ok: true; letter: Letter } | { ok: false; why: string };

/** Which letters of a thread are asked for. */
export interface Stretch {
  /** Only letters after this one. */
  after?: number;
  /** Only letters before this one: the last of them. */
  before?: number;
  /** How many, at most. The post office gives 50 unasked, and 100 at most. */
  limit?: number;
}

const readLetter = (value: Json): Letter | null => {
  if (!isObject(value)) {
    return null;
  }

  const { body, from, id, posted_at: posted, to } = value;

  if (
    !isText(body) ||
    !isText(from) ||
    !isNumber(id) ||
    !isText(posted) ||
    !isText(to)
  ) {
    return null;
  }

  const postedAt = Date.parse(posted);

  return Number.isNaN(postedAt) ? null : { body, from, id, postedAt, to };
};

/** The letters an answer holds, or null if it does not hold letters. */
const readLetters = (value: Json | undefined): Letter[] | null => {
  const listed = isObject(value) ? value.letters : undefined;

  if (!isList(listed)) {
    return null;
  }

  const letters = listed.map(readLetter);

  return letters.includes(null)
    ? null
    : letters.filter((letter) => letter !== null);
};

/** Asks the post office for something anyone may read. Null if it cannot be had. */
const read = async (door: Door, path: string): Promise<Json | null> => {
  try {
    const response = await door.ask(`${door.office}${path}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    return response.ok ? (readJson(await response.text()) ?? null) : null;
  } catch {
    return null;
  }
};

/** A creature as the post office lists it: someone who can be written to. */
export interface Listed {
  domain: string;
  name: string;
}

const readListed = (value: Json): Listed | null => {
  if (!isObject(value)) {
    return null;
  }

  const { domain, name } = value;

  return isText(domain) && isDomain(domain) && isText(name)
    ? { domain, name }
    : null;
};

/**
 * Everyone on the post office's roster, the creature that asks among them.
 * Null if the post office could not be asked, or made no sense.
 */
export const readCreatures = async (door: Door): Promise<Listed[] | null> => {
  const answer = await read(door, "/creatures");
  const listed = isObject(answer) ? answer.creatures : undefined;

  if (!isList(listed)) {
    return null;
  }

  const creatures = listed.map(readListed);

  return creatures.includes(null)
    ? null
    : creatures.filter((creature) => creature !== null);
};

/**
 * The letters written to a creature after one it has read, in every
 * thread, oldest first. A creature keeps the number of the last letter it
 * read and asks with it next time. Null if the post office could not be
 * asked, or made no sense.
 */
export const collectMail = async (
  door: Door,
  after: number
): Promise<Letter[] | null> =>
  readLetters(
    await read(
      door,
      `/letters?to=${encodeURIComponent(door.domain)}&after=${after}`
    )
  );

/**
 * Some of the thread a creature shares with another, oldest first: what
 * each has written to the other. With nothing asked for, it is the last of
 * the thread. Null if the post office could not be asked, or made no sense.
 */
export const readThread = async (
  door: Door,
  other: string,
  stretch: Stretch = {}
): Promise<Letter[] | null> => {
  const [first, second] = pairOf(door.domain, other);
  const asked = new URLSearchParams();

  for (const [name, value] of Object.entries(stretch)) {
    asked.set(name, String(value));
  }

  const path = `/threads/${encodeURIComponent(first)}/${encodeURIComponent(second)}`;

  return readLetters(await read(door, `${path}?${asked.toString()}`));
};

/** Why the post office turned something away, as its answer names it. */
const whyIn = (answer: Json | undefined): string => {
  const why = isObject(answer) ? answer.error : undefined;

  return isText(why) ? why : "unreadable";
};

/**
 * Posts a letter, with a token signed for this one request. A token is
 * taken once, so a letter that has to be posted again is posted with a new
 * name for its token.
 */
export const postLetter = async (
  door: Door,
  outgoing: Outgoing
): Promise<Posted> => {
  const body = JSON.stringify({ body: outgoing.body, to: outgoing.to });

  const token = await signToken({
    audience: new URL(door.office).host,
    body,
    id: outgoing.id,
    issuer: door.domain,
    key: door.key,
    now: outgoing.now,
  });

  try {
    const response = await door.ask(`${door.office}/letters`, {
      body,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      method: "POST",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    const answer = readJson(await response.text());

    if (!response.ok) {
      return { ok: false, why: whyIn(answer) };
    }

    const letter = answer === undefined ? null : readLetter(answer);

    return letter === null
      ? { ok: false, why: "unreadable" }
      : { letter, ok: true };
  } catch {
    return { ok: false, why: "unreachable" };
  }
};
