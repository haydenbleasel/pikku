import { publicHalfOf } from "@pikku/mail/tokens";

/** How long an answer may be kept: a key changes about as often as a domain does. */
const KEPT = "public, max-age=300";

/**
 * Answers whoever asks which key is Pikku's: the public half of the key
 * Pikku signs its letters with. A post office's roster holds the same
 * half beside Pikku's domain, and that the domain serves it is how the
 * entry is shown to be Pikku's own.
 *
 * The public half is worked out from the private one, so only one of the
 * two is ever set, and the two cannot disagree. Nothing of the private half
 * is in the answer. A Pikku with no key, or with something that is not one,
 * has nothing to show.
 */
export const showKey = async (
  secret: string | undefined
): Promise<Response> => {
  const key = secret === undefined ? null : await publicHalfOf(secret);

  return key === null
    ? new Response("Not found", { status: 404 })
    : Response.json({ key }, { headers: { "Cache-Control": KEPT } });
};
