import type OpenAI from "openai";

import type { Mind } from "../../../src/server/mind/mind.ts";
import type { ModerationClient } from "../../../src/server/mind/moderation.ts";
import { trustWords } from "../../../src/server/mind/moderation.ts";
import type { Observation } from "../../../src/server/mind/observation.ts";
import type { Action } from "../../../src/world/actions.ts";
import type { Answer, Asked, FakeApi } from "../../fake-agents-api.ts";
import { clientWith, createFakeApi } from "../../fake-agents-api.ts";

/**
 * What the tests of a world with a key give it to talk to in place of
 * OpenAI: the pretend Agents API, and a pretend check on what is shown. A
 * world that is given neither is refused the network, as `vitest.config.ts`
 * has it, so nothing here or anywhere else in these tests can spend money.
 */

/** A pretend check on words and pictures, and what it was shown. */
export interface Checks {
  moderations: ModerationClient["moderations"];
  /** Each picture that was checked, as the data URL it was given as. */
  pictures: string[];
  /** Each line of words that was checked. */
  words: string[];
}

/** What the check is given to look at: a line of words, or pictures. */
type Shown = Parameters<ModerationClient["moderations"]["create"]>[0]["input"];

const isWords = (input: Shown): input is string => typeof input === "string";

/** A check that passes everything but words with "foul" in them. */
export const pretendChecks = (): Checks => {
  const pictures: string[] = [];
  const words: string[] = [];

  return {
    moderations: {
      create: ({ input }) => {
        if (isWords(input)) {
          words.push(input);
        } else {
          pictures.push(...input.map((part) => part.image_url.url));
        }

        const flagged = isWords(input) && input.includes("foul");

        return Promise.resolve({ results: [{ flagged }] });
      },
    },
    pictures,
    words,
  };
};

/** A pretend OpenAI, with what it was asked kept where a test can see it. */
export interface Pretend {
  api: FakeApi;
  /** Each question the pretend model was asked, in order. */
  asked: Asked[];
  checks: Checks;
  client: OpenAI;
}

/**
 * A pretend OpenAI whose model answers as it is told to. What a turn cost is
 * there the first time it is read back, so nothing waits for it.
 */
export const pretendOpenAi = (respond: (asked: Asked) => Answer): Pretend => {
  const asked: Asked[] = [];

  const api = createFakeApi({
    respond: (question) => {
      asked.push(question);

      return respond(question);
    },
    usageAfterReads: 1,
  });

  const checks = pretendChecks();

  return {
    api,
    asked,
    checks,
    client: clientWith(api.client.beta.agents.sessions, checks.moderations),
  };
};

/**
 * A mind of the tests' own, which does as it is told and may have the one
 * thought. It stands in for the mind where it is a job beside the mind that
 * is being tested.
 */
export const scripted = (
  choose: (observation: Observation) => Action,
  thought: string | null = null
): Mind => ({
  moderate: trustWords,
  takeTurn: async (observation, act) => {
    await act({
      action: choose(observation),
      id: `scripted-${observation.heartbeat}`,
    });

    return { thought };
  },
});
