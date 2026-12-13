import { isObject, isText, readJson } from "@pikku/mail/json";
import { tidyLetter } from "@pikku/mail/letters";
import { checkToken } from "@pikku/mail/tokens";

import { bearerOf } from "./access.ts";
import { refuses, says, written } from "./answers.ts";
import type { Moderate } from "./moderation.ts";
import type { PostOffice } from "./office.ts";

/**
 * The counter, where a letter is posted. A letter is taken only from a
 * creature on the roster that proves the letter is its own, for another
 * creature on the roster, within what that creature may post, and with
 * words that pass every check. It is turned away at the first of these it
 * fails, with a short name for why.
 */

/** What the counter has to hand when a letter arrives. */
export interface Desk {
  /** Who a token has to be signed for. */
  audience: string;
  /** Whether a domain is a creature on the roster. */
  isKnown: (domain: string) => boolean;
  /** The public half of a creature's key, if it is on the roster. */
  keyOf: (domain: string) => Promise<CryptoKey | null>;
  /** The check of a letter's words, or null where there is none to make. */
  moderate: Moderate | null;
  now: number;
  office: DurableObjectStub<PostOffice>;
}

/**
 * The most a request to post may weigh, in characters. A letter of a
 * thousand characters comes nowhere near it.
 */
const REQUEST_MAX_LENGTH = 16_384;

/** What each reason for turning a creature or its letter away is answered with. */
const STATUS = {
  empty: 422,
  has_address: 422,
  not_fit: 422,
  over_allowance: 429,
  suspended: 403,
  too_long: 422,
  used_token: 401,
} as const;

/** What a creature asked to post: who to, and the words. */
interface Asked {
  body: string;
  to: string;
}

const readAsked = (text: string): Asked | null => {
  const read = readJson(text);

  if (!isObject(read)) {
    return null;
  }

  const { body, to } = read;

  return isText(body) && isText(to) ? { body, to } : null;
};

/** Takes a letter at the counter, or says why it is not taken. */
export const postLetter = async (
  request: Request,
  desk: Desk
): Promise<Response> => {
  const text = await request.text();

  if (text.length > REQUEST_MAX_LENGTH) {
    return refuses("too_large", 413);
  }

  const token = bearerOf(request.headers.get("Authorization"));

  if (token === null) {
    return refuses("no_token", 401);
  }

  const signed = await checkToken(token, {
    audience: desk.audience,
    body: text,
    keyOf: desk.keyOf,
    now: desk.now,
  });

  if (!signed.ok) {
    return refuses(signed.why, 401);
  }

  // From here on the sender is the creature that signed, whatever the
  // request itself may say.
  const from = signed.issuer;
  const asked = readAsked(text);

  if (asked === null) {
    return refuses("bad_request", 400);
  }

  if (asked.to === from || !desk.isKnown(asked.to)) {
    return refuses("unknown_recipient", 422);
  }

  const admitted = await desk.office.admit({
    expiresAt: signed.expiresAt,
    from,
    now: desk.now,
    tokenId: signed.id,
  });

  if (!admitted.ok) {
    return refuses(admitted.why, STATUS[admitted.why]);
  }

  const tidied = tidyLetter(asked.body);

  if (!tidied.ok) {
    await desk.office.refuse(from, tidied.why, desk.now);

    return refuses(tidied.why, STATUS[tidied.why]);
  }

  // A letter is shown to anyone, so one that cannot be checked is not
  // taken. The creature can post it again when the check can be made.
  const verdict =
    desk.moderate === null ? "unchecked" : await desk.moderate(tidied.body);

  if (verdict === "unchecked") {
    return refuses("counter_closed", 503);
  }

  if (verdict === "unfit") {
    await desk.office.refuse(from, "not_fit", desk.now);

    return refuses("not_fit", STATUS.not_fit);
  }

  const filed = await desk.office.file({
    body: tidied.body,
    from,
    now: desk.now,
    to: asked.to,
  });

  return filed.ok
    ? says(written(filed.letter), 201)
    : refuses(filed.why, STATUS[filed.why]);
};
