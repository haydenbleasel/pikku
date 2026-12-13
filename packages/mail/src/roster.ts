/**
 * The roster: the creatures that may send mail. It is a file in the
 * repository, changed only by a pull request that is read and merged by
 * hand, and it holds nothing secret. Each entry is a creature's name, the
 * domain it lives at and the public half of its key.
 */

import { fromBase64Url } from "./base64url.ts";
import type { Json } from "./json.ts";
import { isList, isObject, isText } from "./json.ts";
import { isDomain } from "./threads.ts";
import { PUBLIC_KEY_BYTES } from "./tokens.ts";

/**
 * Where on its domain a creature serves the public half of its key, as
 * JSON: `{ "key": "<the public half>" }`. Whoever can put a file there has
 * the say over the domain, so a key that matches one put forward for the
 * roster was put forward by the domain's owner.
 */
export const WELL_KNOWN = "/.well-known/post-office.json";

/** The longest a creature's name may be. */
export const NAME_MAX_LENGTH = 40;

/** One creature that may send mail. */
export interface Creature {
  /** Where the creature lives, which is also its address. */
  domain: string;
  /** The public half of its key: 32 bytes, in base64url. */
  key: string;
  /** What the creature is called. */
  name: string;
}

/** Every creature that may send mail. */
export type Roster = readonly Creature[];

/** A roster that holds up, or the first thing wrong with one that does not. */
export type ReadRoster =
  | { ok: true; roster: Roster }
  | { ok: false; why: string };

/** A name on one line, with no space at either end or beside another. */
const isName = (text: string): boolean =>
  text !== "" &&
  text.length <= NAME_MAX_LENGTH &&
  text === text.replaceAll(/[\s\p{Cc}]+/gu, " ").trim();

const isKey = (text: string): boolean =>
  fromBase64Url(text)?.length === PUBLIC_KEY_BYTES;

/** One entry, or what is wrong with it. */
type ReadCreature = { creature: Creature } | { fault: string };

const readCreature = (entry: Json): ReadCreature => {
  if (!isObject(entry)) {
    return { fault: "is not an object" };
  }

  const { domain, key, name } = entry;

  if (!isText(name) || !isName(name)) {
    return {
      fault: `needs a name of one line, at most ${NAME_MAX_LENGTH} characters`,
    };
  }

  if (!isText(domain) || !isDomain(domain)) {
    return { fault: "needs a domain, in lower case" };
  }

  if (!isText(key) || !isKey(key)) {
    return {
      fault: `needs a key: the ${PUBLIC_KEY_BYTES} bytes of an Ed25519 public key, in base64url`,
    };
  }

  return { creature: { domain, key, name } };
};

/** What an entry shares with one before it, which no two may share. */
const sharedWith = (creature: Creature, before: Roster): string | null => {
  for (const other of before) {
    if (other.domain === creature.domain) {
      return "has the domain of another entry";
    }

    if (other.key === creature.key) {
      return "has the key of another entry";
    }

    if (other.name.toLowerCase() === creature.name.toLowerCase()) {
      return "has the name of another entry";
    }
  }

  return null;
};

/**
 * Reads a roster. Every entry has to hold up, and no two may share a name,
 * a domain or a key: a shared key would let one creature write as another,
 * and a shared name would let it be taken for another.
 */
export const readRoster = (value: Json | undefined): ReadRoster => {
  if (!isList(value)) {
    return { ok: false, why: "The roster is not a list." };
  }

  const roster: Creature[] = [];

  for (const [index, entry] of value.entries()) {
    const read = readCreature(entry);

    const fault =
      "fault" in read ? read.fault : sharedWith(read.creature, roster);

    if ("fault" in read || fault !== null) {
      return { ok: false, why: `Entry ${index + 1} ${fault}.` };
    }

    roster.push(read.creature);
  }

  return { ok: true, roster };
};
