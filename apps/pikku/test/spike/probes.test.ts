import { describe, expect, it } from "bun:test";

import { createBudget } from "../../scripts/spike/budget.ts";
import type { HeldCall, ProbeContext } from "../../scripts/spike/probes.ts";
import {
  answerHeldCall,
  holdToolCall,
  probeDefaults,
  probeImage,
  probeModel,
  probeRepeatCreate,
  probeWebSearch,
} from "../../scripts/spike/probes.ts";
import type { Answer, Asked, FakeOptions } from "../fake-agents-api.ts";
import { clientWith, createFakeApi } from "../fake-agents-api.ts";

/** A pretend model that does whatever each probe asks of it. */
const obliging = (asked: Asked): Answer => {
  if (asked.tools.includes("read_note")) {
    return { call: { args: {}, name: "read_note" }, text: "Back at four." };
  }

  if (asked.tools.includes("web_search")) {
    return { search: true, text: "Leaves, mostly." };
  }

  return { text: asked.hasImage ? "Red." : "ok" };
};

const setUp = (fake: Partial<FakeOptions> = {}) => {
  const api = createFakeApi({ baseTokens: 2500, respond: obliging, ...fake });

  const context: ProbeContext = {
    budget: createBudget(5),
    client: api.client,
    keepSessions: false,
    log: () => null,
    timeoutMs: 5000,
  };

  return { api, context };
};

/** The same, but on an API that will not let a session be removed. */
const setUpStuck = (fake: Partial<FakeOptions> = {}) => {
  const { api, context } = setUp(fake);
  const lines: string[] = [];

  const stuck: ProbeContext = {
    ...context,
    client: clientWith({
      ...api.client.beta.agents.sessions,
      delete: () => Promise.reject(new Error("It would not go.")),
    }),
    log: (line) => {
      lines.push(line);
    },
  };

  return { api, context: stuck, lines };
};

/** Leaves a call unanswered, and fails the test if that did not work. */
const hold = async (context: ProbeContext): Promise<HeldCall> => {
  const held = await holdToolCall(context, "gpt-6-luna");

  if ("error" in held) {
    throw new Error(held.error);
  }

  return held;
};

describe("asking which models are accepted", () => {
  it("reports an accepted model and what the harness alone costs", async () => {
    const { api, context } = setUp();
    const probe = await probeModel(context, "gpt-6-luna");

    expect(probe).toMatchObject({
      accepted: true,
      error: null,
      model: "gpt-6-luna",
      spend: { consumed: 0, limit: 500 },
      text: "ok",
    });
    expect(probe.usage?.input).toBe(2500);
    expect(api.deleted).toStrictEqual(["sess_1"]);
  });

  it("reports a model the API turns down, and why", async () => {
    const { context } = setUp({ rejects: ["gpt-6.2-sol"] });
    const probe = await probeModel(context, "gpt-6.2-sol");

    expect(probe).toMatchObject({ accepted: false, usage: null });
    expect(probe.error).toContain("model_not_found");
  });

  it("strips the session back, or leaves every default on", async () => {
    const { api, context } = setUp();
    await probeModel(context, "gpt-6-luna");
    await probeDefaults(context, "gpt-6-luna");
    const [lean, defaults] = [...api.created.values()];

    expect(lean?.agent).toStrictEqual({
      model: "gpt-6-luna",
      multi_agent: { enabled: false },
      tools: [{ enabled: false, type: "programmatic_tool_calling" }],
    });
    expect(defaults?.agent).toStrictEqual({ model: "gpt-6-luna" });
  });

  it("counts what it spends against the budget", async () => {
    const { context } = setUp();
    await probeModel(context, "gpt-6.1-terra");

    // 2,500 input tokens at $1 and 40 output tokens at $5, per million.
    expect(context.budget.spent()).toBeCloseTo(0.0027, 10);
  });

  it("turns down a tool the model reaches for, and hears it out", async () => {
    const { api, context } = setUp({
      respond: () => ({ call: { args: {}, name: "read_note" }, text: "ok" }),
    });

    const probe = await probeModel(context, "gpt-6-luna");

    expect(api.results).toMatchObject([
      { error: "That tool is not available.", success: false },
    ]);
    expect(probe).toMatchObject({ accepted: true, error: null, text: "ok" });
  });

  it("says so when the session cannot be removed, and still answers", async () => {
    const { api, context, lines } = setUpStuck();
    const probe = await probeModel(context, "gpt-6-luna");

    expect(probe).toMatchObject({
      accepted: true,
      spend: { consumed: 0, limit: 500 },
    });
    expect(lines).toStrictEqual([
      "  could not tidy session: Error: It would not go.",
    ]);
    expect(api.open()).toStrictEqual(["sess_1"]);
  });
});

describe("asking the other questions", () => {
  it("sees a web search happen", async () => {
    const { context } = setUp();
    const probe = await probeWebSearch(context, "gpt-6-luna");

    expect(probe).toMatchObject({ text: "Leaves, mostly.", worked: true });
    expect(probe.items).toMatchObject({ web_search_call: 1 });
    expect(context.budget.spent()).toBeGreaterThan(0.01);
  });

  it("does not count an answer given without searching", async () => {
    const { context } = setUp({ respond: () => ({ text: "Leaves." }) });

    await expect(probeWebSearch(context, "gpt-6-luna")).resolves.toMatchObject({
      worked: false,
    });
  });

  it("sends a picture and checks it was seen", async () => {
    const { api, context } = setUp();
    const probe = await probeImage(context, "gpt-6-luna");
    const [params] = api.created.values();

    expect(probe).toMatchObject({ text: "Red.", worked: true });
    expect(JSON.stringify(params?.input)).toContain("data:image/png;base64,");
  });

  it("does not count a picture that was not seen", async () => {
    const { context } = setUp({ respond: () => ({ text: "I see no image." }) });

    await expect(probeImage(context, "gpt-6-luna")).resolves.toMatchObject({
      worked: false,
    });
  });
});

describe("creating a session twice with one key", () => {
  it("sees one session when the key is honoured", async () => {
    const { api, context } = setUp({ honoursKeys: true });

    await expect(
      probeRepeatCreate(context, "gpt-6-luna")
    ).resolves.toStrictEqual({ error: null, sameSession: true });
    expect(api.deleted).toStrictEqual(["sess_1"]);
  });

  it("sees two sessions when the key is ignored, and removes both", async () => {
    const { api, context } = setUp();

    await expect(
      probeRepeatCreate(context, "gpt-6-luna")
    ).resolves.toStrictEqual({ error: null, sameSession: false });
    expect(api.deleted).toStrictEqual(["sess_1", "sess_2"]);
  });

  it("says so when it cannot tell", async () => {
    const { context } = setUp({ rejects: ["gpt-6-luna"] });
    const probe = await probeRepeatCreate(context, "gpt-6-luna");

    expect(probe.sameSession).toBeNull();
    expect(probe.error).toContain("model_not_found");
  });

  it("waits for a turn that is still running before counting its cost", async () => {
    const { api, context } = setUp({ honoursKeys: true });
    const { sessions } = api.client.beta.agents;
    let reads = 0;

    // The first look finds the turn under way, as the real API would.
    const client = clientWith({
      ...sessions,
      retrieve: async (id: string) => {
        reads += 1;
        const found = await sessions.retrieve(id);

        return reads === 1 ? { ...found, status: "in_progress" } : found;
      },
    });

    await probeRepeatCreate({ ...context, client }, "gpt-6-luna");

    expect(reads).toBe(2);
    // 2,500 input tokens at 10 cents and 40 output tokens at 50, per million.
    expect(context.budget.spent()).toBeCloseTo(0.00027, 10);
    expect(api.deleted).toStrictEqual(["sess_1"]);
  });

  it("says so when a session it made cannot be removed", async () => {
    const { context, lines } = setUpStuck({ honoursKeys: true });

    await expect(
      probeRepeatCreate(context, "gpt-6-luna")
    ).resolves.toStrictEqual({ error: null, sameSession: true });
    expect(lines).toStrictEqual([
      "  could not tidy session: Error: It would not go.",
    ]);
  });
});

describe("leaving a tool call unanswered", () => {
  it("holds the call, then answers it and sees the turn finish", async () => {
    const { api, context } = setUp();
    const held = await hold(context);

    expect(held).toMatchObject({
      call: { name: "read_note" },
      sessionId: "sess_1",
    });
    expect(api.results).toStrictEqual([]);

    const probe = await answerHeldCall(context, held);

    expect(probe).toMatchObject({
      accepted: true,
      error: null,
      statusAfterWait: "requires_action",
      text: "Back at four.",
    });
    expect(api.results).toHaveLength(1);
  });

  it("says so if the model never calls the tool", async () => {
    const { context } = setUp({ respond: () => ({ text: "No thanks." }) });

    await expect(holdToolCall(context, "gpt-6-luna")).resolves.toStrictEqual({
      error: "The model answered without calling the tool.",
    });
  });

  it("says why if the session could not be opened at all", async () => {
    const { context } = setUp({ rejects: ["gpt-6-luna"] });

    await expect(holdToolCall(context, "gpt-6-luna")).resolves.toStrictEqual({
      error: "model_not_found: 404 The model gpt-6-luna does not exist.",
    });
  });

  it("reports a session that has gone by the time it is answered", async () => {
    const { api, context } = setUp();
    const held = await hold(context);
    await api.client.beta.agents.sessions.delete("sess_1");
    const probe = await answerHeldCall(context, held);

    expect(probe.accepted).toBeFalsy();
    expect(probe.error).toContain("not_found");
  });
});
