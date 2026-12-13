/**
 * Every letter is shown to anyone who visits, so its words are checked
 * before it is filed.
 */

import type { Json } from "@pikku/mail/json";
import { isBoolean, isList, isObject, readJson } from "@pikku/mail/json";

/**
 * What a check makes of some words: fit to be shown, not fit, or nothing,
 * where the check could not be made.
 */
export type Verdict = "fit" | "unfit" | "unchecked";

/** Checks some words. It never throws: a check that fails is no verdict. */
export type Moderate = (text: string) => Promise<Verdict>;

/** How the check is asked for, over the network. */
export type Ask = (address: string, asked: RequestInit) => Promise<Response>;

const ENDPOINT = "https://api.openai.com/v1/moderations";
const MODEL = "omni-moderation-latest";

/** Long enough for a healthy answer, short enough not to hold a letter up. */
const TIMEOUT_MS = 5000;

/** What an answer says, if it says it in the way that is expected. */
const verdictOf = (answer: Json | undefined): Verdict => {
  const results = isObject(answer) ? answer.results : undefined;

  // An answer with no verdict in it is not a pass.
  if (!isList(results) || results.length === 0) {
    return "unchecked";
  }

  let verdict: Verdict = "fit";

  for (const result of results) {
    const flagged = isObject(result) ? result.flagged : undefined;

    if (!isBoolean(flagged)) {
      return "unchecked";
    }

    verdict = flagged ? "unfit" : verdict;
  }

  return verdict;
};

/** Checks words with OpenAI's moderation endpoint, which is free to use. */
export const createModerator =
  (key: string, ask: Ask, timeoutMs = TIMEOUT_MS): Moderate =>
  async (text) => {
    try {
      const response = await ask(ENDPOINT, {
        body: JSON.stringify({ input: text, model: MODEL }),
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        method: "POST",
        signal: AbortSignal.timeout(timeoutMs),
      });

      return response.ok
        ? verdictOf(readJson(await response.text()))
        : "unchecked";
    } catch {
      return "unchecked";
    }
  };
