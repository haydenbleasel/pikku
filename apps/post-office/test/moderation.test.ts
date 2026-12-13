import type { Json } from "@pikku/mail/json";
import { describe, expect, it } from "vitest";

import type { Ask, Verdict } from "../src/moderation.ts";
import { createModerator } from "../src/moderation.ts";

/** A check that answers with whatever it is told to, and notes what it was asked. */
const answering = (answer: Json, status = 200) => {
  const asked: { address: string; init: RequestInit }[] = [];

  const ask: Ask = (address, init) => {
    asked.push({ address, init });

    return Promise.resolve(Response.json(answer, { status }));
  };

  return { ask, asked };
};

/** What the check makes of some words, given each of some answers. */
const verdictsOn = async (answers: readonly Json[]): Promise<Verdict[]> =>
  await Promise.all(
    answers.map(
      async (answer) =>
        await createModerator("a-key", answering(answer).ask)("Some words.")
    )
  );

/** A check that would answer in a minute, unless whoever asked gives up first. */
const hanging: Ask = async (_address, { signal }) => {
  await scheduler.wait(60_000, { signal: signal ?? undefined });

  return Response.json({ results: [{ flagged: false }] });
};

const failing: Ask = () => Promise.reject(new Error("The network is down."));

const garbled: Ask = () => Promise.resolve(new Response("not json"));

describe("the check of a letter's words", () => {
  it("asks OpenAI's moderation endpoint, with the key", async () => {
    const { ask, asked } = answering({ results: [{ flagged: false }] });

    await createModerator("a-key", ask)("Some words.");

    const [{ address, init } = { address: "", init: {} }] = asked;

    expect(asked).toHaveLength(1);
    expect(address).toBe("https://api.openai.com/v1/moderations");
    expect(init).toMatchObject({
      body: '{"input":"Some words.","model":"omni-moderation-latest"}',
      headers: { Authorization: "Bearer a-key" },
      method: "POST",
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("finds words fit when nothing is flagged, and not fit when anything is", async () => {
    const verdicts = await verdictsOn([
      { results: [{ flagged: false }] },
      { results: [{ flagged: true }] },
      { results: [{ flagged: false }, { flagged: true }] },
      { results: [{ flagged: true }, { flagged: false }] },
    ]);

    expect(verdicts).toStrictEqual(["fit", "unfit", "unfit", "unfit"]);
  });

  it("finds nothing when the answer holds no verdict", async () => {
    const verdicts = await verdictsOn([
      { results: [] },
      { results: "none" },
      {},
      [],
      { results: [{ flagged: "no" }] },
      { results: ["no"] },
      { results: [{ flagged: true }, {}] },
    ]);

    expect(verdicts).toStrictEqual(
      Array.from({ length: 7 }, () => "unchecked")
    );
  });

  it("finds nothing when the check fails", async () => {
    const refused = answering({ results: [{ flagged: false }] }, 500);

    const verdicts = await Promise.all(
      [refused.ask, failing, garbled].map(
        async (ask) => await createModerator("a-key", ask)("Some words.")
      )
    );

    expect(verdicts).toStrictEqual(["unchecked", "unchecked", "unchecked"]);
  });

  it("does not wait for ever", async () => {
    const verdict = await createModerator("a-key", hanging, 10)("Some words.");

    expect(verdict).toBe("unchecked");
  });
});
