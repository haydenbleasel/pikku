import { describe, expect, it } from "bun:test";

import type OpenAI from "openai";

import { askOnce } from "../../src/server/mind/ask-once.ts";
import type { Answer } from "../fake-agents-api.ts";
import {
  clientWith,
  createFakeApi,
  event,
  toAsync,
} from "../fake-agents-api.ts";

const LABELS = { purpose: "pikku-test", world: "world-1" };

/** Asks the one question these tests ask, and keeps what is logged. */
const ask = async (client: OpenAI) => {
  const lines: string[] = [];

  const outcome = await askOnce({
    agent: { model: "gpt-6-luna" },
    client,
    input: "What is the tide doing?",
    limitCents: 5,
    log: (line) => {
      lines.push(line);
    },
    metadata: LABELS,
  });

  return { lines, outcome };
};

/** A pretend model that reaches for a tool before it answers. */
const reaching = (): Answer => ({
  call: { args: { place: "cove" }, name: "go_to" },
  text: "Coming in.",
});

const listed = <T>(items: readonly T[]): AsyncIterable<T> => ({
  async *[Symbol.asyncIterator]() {
    yield* items;
  },
});

/**
 * A pretend Agents API whose one session fails as soon as it is opened,
 * before it has taken a turn. It keeps a note of what it removed.
 */
const failingAtOnce = () => {
  const removed: string[] = [];

  const client = clientWith({
    create: () =>
      Promise.resolve(
        toAsync([
          event({ session: { id: "sess_9" }, type: "agent.session.created" }),
          event({
            session: { error: "It fell over.", id: "sess_9" },
            type: "agent.session.failed",
          }),
        ])
      ),
    delete: (id: string) => {
      removed.push(id);

      return Promise.resolve({ deleted: true, id });
    },
    list: () => listed([]),
    retrieve: (id: string) => Promise.resolve({ id, status: "failed" }),
  });

  return { client, removed };
};

describe("asking a model one question", () => {
  it("gives the answer and what it cost, and removes the session", async () => {
    const api = createFakeApi({
      respond: () => ({ text: "Going out." }),
      usageAfterReads: 1,
    });

    const { lines, outcome } = await ask(api.client);

    expect(outcome).toMatchObject({
      calls: 0,
      status: "completed",
      text: "Going out.",
    });
    expect(outcome.usage).toMatchObject({ input: 3000, output: 40 });
    expect(api.messages).toStrictEqual(["What is the tide doing?"]);
    expect(api.open()).toStrictEqual([]);
    expect(lines).toStrictEqual([]);
  });

  it("turns down any tool the model reaches for, and still hears it out", async () => {
    const api = createFakeApi({ respond: reaching, usageAfterReads: 1 });
    const { outcome } = await ask(api.client);

    expect(outcome).toMatchObject({
      calls: 1,
      status: "completed",
      text: "Coming in.",
    });
    expect(api.results).toStrictEqual([
      {
        call_id: "call_turn_sess_1_1",
        error: "There are no tools here.",
        success: false,
        turn_id: "turn_sess_1_1",
        type: "agent.session.input.tool_result",
      },
    ]);
    expect(api.open()).toStrictEqual([]);
  });

  it("says how a session failed that never took a turn, and removes it", async () => {
    const { client, removed } = failingAtOnce();
    const { lines, outcome } = await ask(client);

    expect(outcome).toMatchObject({
      error: "It fell over.",
      sessionId: "sess_9",
      status: "failed",
      turnId: null,
    });
    expect(outcome.usage).toBeNull();
    expect(removed).toStrictEqual(["sess_9"]);
    expect(lines).toStrictEqual([]);
  });
});
