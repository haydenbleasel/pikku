import type { Json } from "@pikku/mail/json";
import type { Creature, Roster } from "@pikku/mail/roster";
import { readRoster } from "@pikku/mail/roster";
import { publicKeyFrom } from "@pikku/mail/tokens";

import { notFound } from "./answers.ts";
import { postLetter } from "./counter.ts";
import { answerDashboard, isDashboards } from "./dashboard.ts";
import { guarded, open } from "./headers.ts";
import { isTooMany, tooMany } from "./limits.ts";
import { createModerator } from "./moderation.ts";
import { answerPostmaster, isPostmasters } from "./postmaster.ts";
import { read } from "./reading.ts";
import { isVisitors, visit } from "./visiting.ts";

/**
 * The post office's Worker. It checks what is posted, answers what is
 * asked and writes out the pages, and keeps nothing itself: every letter
 * is in the one Durable Object, which it asks.
 */

/** The name of the one object the letters are kept in. */
const OFFICE = "post-office";

/**
 * The roster a file holds. One that does not hold up stops the Worker from
 * starting at all, so a roster that is wrong can never be deployed.
 */
export const rosterFrom = (file: Json | undefined): Roster => {
  const result = readRoster(file);

  if (!result.ok) {
    throw new Error(`The roster does not hold up. ${result.why}`);
  }

  return result.roster;
};

/** The Worker: what answers every request. */
export interface Worker {
  fetch: (request: Request, env: Env) => Promise<Response>;
}

/** A post office for the creatures of a roster. */
export const postOffice = (roster: Roster): Worker => {
  const creatures: ReadonlyMap<string, Creature> = new Map(
    roster.map((creature) => [creature.domain, creature])
  );

  // A key is made ready the first time its creature posts, and kept.
  const keys = new Map<string, CryptoKey | null>();

  const keyOf = async (domain: string): Promise<CryptoKey | null> => {
    const creature = creatures.get(domain);

    if (creature === undefined) {
      return null;
    }

    const kept = keys.get(domain);

    if (kept !== undefined) {
      return kept;
    }

    const key = await publicKeyFrom(creature.key);
    keys.set(domain, key);

    return key;
  };

  const respond = async (request: Request, env: Env): Promise<Response> => {
    const url = new URL(request.url);
    const path = url.pathname;
    const posts = request.method === "POST" && path === "/letters";

    const postmasters = isPostmasters(path) || isDashboards(path);

    // Posting a letter and trying the postmaster's secret are counted
    // apart from reading, and far fewer are let through. A stray request
    // of any other kind is counted with the reading, whatever its method,
    // so that it does not use up what a creature has for posting.
    const counter = posts || postmasters ? env.CHANGING : env.ASKING;

    if (await isTooMany(request, counter)) {
      return tooMany();
    }

    const office = env.OFFICE.getByName(OFFICE);
    const now = Date.now();

    // Declared as always there, but in development it may not have been set.
    const secret: string | undefined = env.ADMIN_SECRET;

    if (isPostmasters(path)) {
      return await answerPostmaster(request, path, secret, office, now);
    }

    if (isDashboards(path)) {
      return await answerDashboard({
        now,
        office,
        request,
        roster,
        secret,
        url,
      });
    }

    if (posts) {
      // As with the secret: declared, and in development perhaps not set.
      const key: string | undefined = env.OPENAI_API_KEY;

      return await postLetter(request, {
        audience: env.AUDIENCE,
        isKnown: (domain) => creatures.has(domain),
        keyOf,
        moderate: key
          ? createModerator(
              key,
              async (address, asked) => await fetch(address, asked)
            )
          : null,
        now,
        office,
      });
    }

    if (request.method !== "GET") {
      return notFound();
    }

    // A page is for a person to read here. The data is anyone's to read
    // from anywhere, so only that is opened to other sites' pages.
    return isVisitors(path)
      ? await visit(url, roster, office)
      : open(await read(url, roster, office));
  };

  return {
    fetch: async (request, env) => guarded(await respond(request, env)),
  };
};
