import type { Json } from "@pikku/mail/json";
import { isObject, isText, readJson } from "@pikku/mail/json";
import type { Creature, Roster } from "@pikku/mail/roster";
import { readRoster } from "@pikku/mail/roster";

/**
 * How a creature shows that the domain in its roster entry is its own. It
 * serves the public half of its key from that domain, and a check on the
 * pull request that would add it reads the key from there and compares the
 * two. Whoever can put a file on a domain has the say over it, so a key
 * that matches was put forward by the domain's owner.
 *
 * The check only helps the postmaster, who still reads the request and
 * decides. The Worker never runs any of this.
 */

/** Where on its domain a creature serves the public half of its key. */
export const WELL_KNOWN = "/.well-known/post-office.json";

/** The most a creature's file may weigh, in characters. A key is 43. */
const FILE_MAX_LENGTH = 4096;

/** How long a creature's domain is given to answer. */
const TIMEOUT_MS = 10_000;

/** How a creature's file is asked for, over the network. */
export type Ask = (address: string, asked: RequestInit) => Promise<Response>;

/**
 * The entries of a proposed roster that have to be shown again: the ones
 * that are new, and the ones whose key is not the one their domain has now.
 * An entry that only changed its name has nothing new to show.
 */
export const toProve = (proposed: Roster, current: Roster): Creature[] =>
  proposed.filter(
    (creature) =>
      !current.some(
        (known) =>
          known.domain === creature.domain && known.key === creature.key
      )
  );

/** The key a creature's file holds, if it is a file of the kind expected. */
const keyIn = (file: Json | undefined): string | null => {
  const key = isObject(file) ? file.key : undefined;

  return isText(key) ? key : null;
};

/** What a domain serves as its creature's key, or why it could not be read. */
const keyServedAt = async (
  domain: string,
  ask: Ask
): Promise<{ key: string } | { why: string }> => {
  const address = `https://${domain}${WELL_KNOWN}`;

  try {
    // A domain that sends the asker elsewhere has not answered for itself.
    const response = await ask(address, {
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      return { why: `${address} answered ${response.status}` };
    }

    const text = await response.text();
    const key = text.length > FILE_MAX_LENGTH ? null : keyIn(readJson(text));

    return key === null
      ? { why: `${address} is not a file with a key in it` }
      : { key };
  } catch {
    return { why: `${address} could not be read` };
  }
};

/** Whether a creature's domain serves the key its entry holds, and if not, why. */
export const provenBy = async (
  creature: Creature,
  ask: Ask
): Promise<string | null> => {
  const served = await keyServedAt(creature.domain, ask);

  if ("why" in served) {
    return served.why;
  }

  return served.key === creature.key
    ? null
    : `${creature.domain} serves another key than the one in its entry`;
};

/** What the check makes of a proposed roster. */
export interface Checked {
  /** What was found, a line for each thing, for whoever reads the request. */
  lines: string[];
  ok: boolean;
}

/**
 * Checks the roster a pull request proposes against the one there is. The
 * proposed roster has to hold up, and every entry that is new or has a new
 * key has to be shown by its own domain.
 */
export const checkRoster = async (
  proposed: Json | undefined,
  current: Json | undefined,
  ask: Ask
): Promise<Checked> => {
  const next = readRoster(proposed);
  const now = readRoster(current);

  if (!next.ok) {
    return { lines: [next.why], ok: false };
  }

  // A roster in the repository that does not hold up shows nothing about
  // anyone, so every entry proposed is asked to show itself.
  const asked = toProve(next.roster, now.ok ? now.roster : []);

  if (asked.length === 0) {
    return { lines: ["No entry is new or has a new key."], ok: true };
  }

  const faults = await Promise.all(
    asked.map(async (creature) => await provenBy(creature, ask))
  );

  return {
    lines: asked.map((creature, index) => {
      const fault = faults[index] ?? null;

      return fault === null
        ? `${creature.name} (${creature.domain}): its domain serves the same key.`
        : `${creature.name} (${creature.domain}): ${fault}.`;
    }),
    ok: faults.every((fault) => fault === null),
  };
};
