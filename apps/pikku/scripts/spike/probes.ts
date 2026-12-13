import { setTimeout as sleep } from "node:timers/promises";

import type OpenAI from "openai";
import type { AgentSessionInputMessageParam } from "openai/resources/beta/agents/agents";
import type { SessionCreateParams } from "openai/resources/beta/agents/sessions/sessions";

import type { Usage } from "../../src/server/mind/cost.ts";
import {
  PRICES,
  WEB_SEARCH_DOLLARS,
  costOf,
} from "../../src/server/mind/cost.ts";
import { describeError } from "../../src/server/mind/session-mind.ts";
import type {
  ToolCall,
  ToolResult,
  TurnOutcome,
} from "../../src/server/mind/turn.ts";
import { followTurn, toUsage, withUsage } from "../../src/server/mind/turn.ts";
import type { FunctionTool } from "./brief.ts";
import type { Budget } from "./budget.ts";

/**
 * One-off questions the plan wants answered, each asked with a single short
 * session: which models are accepted, how much the built-in harness adds,
 * whether web search and pictures work without a sandbox, and how long a
 * session will wait for a tool's result.
 */

export interface ProbeContext {
  client: OpenAI;
  budget: Budget;
  timeoutMs: number;
  keepSessions: boolean;
  log: (line: string) => void;
}

type Input = string | AgentSessionInputMessageParam[];

/** The mind's settings with nothing of ours added: no words, no tools. */
const lean = (model: string): SessionCreateParams.Agent => ({
  model,
  multi_agent: { enabled: false },
  tools: [{ enabled: false, type: "programmatic_tool_calling" }],
});

/** What a tool that is not there says to a call. */
interface Refusal {
  ok: false;
  error: string;
}

const refuseCalls = (): Refusal => ({
  error: "That tool is not available.",
  ok: false,
});

type Sessions = OpenAI["beta"]["agents"]["sessions"];

/** Sends a tool's result back to the session that asked for it. */
const sendTo =
  (api: Sessions) =>
  async (id: string, result: ToolResult): Promise<void> => {
    await api.events.create(id, { events: [result] });
  };

/** Where a session's ID is put once its first event has named it. */
interface Opened {
  sessionId: string | null;
}

interface Asked {
  outcome: TurnOutcome | null;
  error: string | null;
  ms: number;
  spend: { limit: number | null; consumed: number | null } | null;
}

/** Opens a session with one message, follows its turn, then tidies up. */
const ask = async (
  context: ProbeContext,
  agent: SessionCreateParams.Agent,
  input: Input
): Promise<Asked> => {
  const { budget, client } = context;
  const { sessions: api } = client.beta.agents;
  const sentAt = performance.now();
  const elapsed = (): number => performance.now() - sentAt;
  const asked: Asked = { error: null, ms: 0, outcome: null, spend: null };
  const opened: Opened = { sessionId: null };

  try {
    const events = await api.create(
      {
        agent,
        environment: { type: "none" },
        input,
        metadata: { purpose: "pikku-spike" },
        spend_control: { limit: budget.sessionLimitCents() },
        stream: true,
        stream_options: { include_obfuscation: false },
      },
      {
        headers: { "Idempotency-Key": crypto.randomUUID() },
        signal: AbortSignal.timeout(context.timeoutMs),
      }
    );

    asked.outcome = await followTurn({
      elapsed,
      events,
      onCall: refuseCalls,
      onSession: (id) => {
        opened.sessionId = id;
      },
      reply: sendTo(api),
      sessionId: null,
    });
    asked.error = asked.outcome.error;
  } catch (error) {
    asked.error = describeError(error);
  }

  asked.ms = Math.round(elapsed());

  if (asked.outcome !== null) {
    asked.outcome = await withUsage(api.turns, asked.outcome);
  }

  const { usage } = asked.outcome ?? {};
  const price = PRICES.get(agent.model ?? "");

  if (usage && price) {
    budget.spend(costOf(usage, price));
  }

  if (opened.sessionId !== null) {
    try {
      const found = await api.retrieve(opened.sessionId);
      asked.spend = found.spend_control;

      if (!context.keepSessions) {
        await api.delete(opened.sessionId);
      }
    } catch (error) {
      context.log(`  could not tidy session: ${describeError(error)}`);
    }
  }

  return asked;
};

export interface ModelProbe {
  model: string;
  accepted: boolean;
  error: string | null;
  ms: number;
  /** With nothing of ours in the prompt, the input is the harness's own. */
  usage: Usage | null;
  text: string;
  spend: Asked["spend"];
}

const GREETING = "Reply with the single word: ok";

/** Whether the API will run a session on this model at all. */
export const probeModel = async (
  context: ProbeContext,
  model: string,
  agent: SessionCreateParams.Agent = lean(model)
): Promise<ModelProbe> => {
  const asked = await ask(context, agent, GREETING);

  return {
    accepted: asked.outcome?.status === "completed",
    error: asked.error,
    model,
    ms: asked.ms,
    spend: asked.spend,
    text: asked.outcome?.text ?? "",
    usage: asked.outcome?.usage ?? null,
  };
};

/** The same question with every default left on, to see what they add. */
export const probeDefaults = (
  context: ProbeContext,
  model: string
): Promise<ModelProbe> => probeModel(context, model, { model });

export interface AnswerProbe {
  worked: boolean;
  error: string | null;
  ms: number;
  usage: Usage | null;
  text: string;
  /** How many items of each type the turn produced. */
  items: Record<string, number>;
}

const toAnswer = (asked: Asked, worked: boolean): AnswerProbe => ({
  error: asked.error,
  items: asked.outcome?.items ?? {},
  ms: asked.ms,
  text: asked.outcome?.text ?? "",
  usage: asked.outcome?.usage ?? null,
  worked,
});

/** Whether the web search tool works in a session with no sandbox. */
export const probeWebSearch = async (
  context: ProbeContext,
  model: string
): Promise<AnswerProbe> => {
  const agent = lean(model);

  const asked = await ask(
    context,
    { ...agent, tools: [...(agent.tools ?? []), { type: "web_search" }] },
    "Search the web to find out what capybaras eat. Answer in one sentence and name the site you read."
  );

  const searches = asked.outcome?.items.web_search_call ?? 0;
  context.budget.spend(searches * WEB_SEARCH_DOLLARS);

  return toAnswer(asked, searches > 0 && asked.outcome?.status === "completed");
};

/** A 32 by 32 red square. */
const RED_SQUARE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR42mN4oKBAU8QwasGoBaMWjFowasGoBaMWjFowasGoBaMWDBULAKWUgD269a5MAAAAAElFTkSuQmCC";

/** Whether a message can carry a picture, as a visitor's gift would. */
export const probeImage = async (
  context: ProbeContext,
  model: string
): Promise<AnswerProbe> => {
  const asked = await ask(context, lean(model), [
    {
      content: [
        {
          text: "What colour is this square? Answer in one word.",
          type: "input_text",
        },
        { image_url: RED_SQUARE, type: "input_image" },
      ],
      role: "user",
    },
  ]);

  const sawRed = /\bred\b/iu.test(asked.outcome?.text ?? "");

  return toAnswer(asked, sawRed && asked.outcome?.status === "completed");
};

const NOTE_TOOL: FunctionTool = {
  description: "Reads the note pinned up at the jetty.",
  name: "read_note",
  parameters: {
    additionalProperties: false,
    properties: {},
    required: [],
    type: "object",
  },
  type: "function",
};

const NOTE = "The note says: back at four.";

/** A tool call that has been asked for and deliberately left unanswered. */
export interface HeldCall {
  model: string;
  sessionId: string;
  call: ToolCall;
  heldAt: number;
}

class HeldError extends Error {
  readonly call: ToolCall;

  constructor(call: ToolCall) {
    super("The call was left unanswered on purpose.");
    this.name = "HeldError";
    this.call = call;
  }
}

/**
 * Starts a turn that calls a tool, and walks away without answering. The
 * session is left waiting so that `answerHeldCall` can try it later.
 */
export const holdToolCall = async (
  context: ProbeContext,
  model: string
): Promise<HeldCall | { error: string }> => {
  const { sessions: api } = context.client.beta.agents;
  const agent = lean(model);
  const opened: Opened = { sessionId: null };

  try {
    const events = await api.create(
      {
        agent: { ...agent, tools: [...(agent.tools ?? []), NOTE_TOOL] },
        environment: { type: "none" },
        input: "Call read_note, then tell me what the note says.",
        metadata: { purpose: "pikku-spike" },
        spend_control: { limit: context.budget.sessionLimitCents() },
        stream: true,
        stream_options: { include_obfuscation: false },
      },
      {
        headers: { "Idempotency-Key": crypto.randomUUID() },
        signal: AbortSignal.timeout(context.timeoutMs),
      }
    );

    await followTurn({
      elapsed: () => 0,
      events,
      onCall: (call) => {
        throw new HeldError(call);
      },
      onSession: (id) => {
        opened.sessionId = id;
      },
      // Never used: the call is held before there is a result to send.
      reply: sendTo(api),
      sessionId: null,
    });

    return { error: "The model answered without calling the tool." };
  } catch (error) {
    const { sessionId } = opened;

    if (error instanceof HeldError && sessionId !== null) {
      return { call: error.call, heldAt: Date.now(), model, sessionId };
    }

    return { error: describeError(error) };
  }
};

export interface ToolWaitProbe {
  waitedSeconds: number;
  /** The session's status after the wait, before the result was sent. */
  statusAfterWait: string | null;
  /** Whether the late result was taken and the turn finished normally. */
  accepted: boolean;
  error: string | null;
  text: string;
}

/** Answers a held call at last, and sees whether the session still cares. */
export const answerHeldCall = async (
  context: ProbeContext,
  held: HeldCall
): Promise<ToolWaitProbe> => {
  const { sessions: api } = context.client.beta.agents;
  const { call, sessionId } = held;

  const probe: ToolWaitProbe = {
    accepted: false,
    error: null,
    statusAfterWait: null,
    text: "",
    waitedSeconds: Math.round((Date.now() - held.heldAt) / 1000),
  };

  try {
    const signal = AbortSignal.timeout(context.timeoutMs);
    const found = await api.retrieve(sessionId);
    probe.statusAfterWait = found.status;

    const events = await api.events.stream(
      sessionId,
      { include_obfuscation: false },
      { signal }
    );

    await api.events.create(sessionId, {
      events: [
        {
          call_id: call.callId,
          output: NOTE,
          success: true,
          turn_id: call.turnId,
          type: "agent.session.input.tool_result",
        },
      ],
    });

    const followed = await followTurn({
      answered: [call.callId],
      elapsed: () => 0,
      events,
      onCall: refuseCalls,
      reply: sendTo(api),
      sessionId,
      turnId: call.turnId,
    });

    const outcome = await withUsage(api.turns, followed);
    probe.accepted = outcome.status === "completed";
    probe.error = outcome.error;
    probe.text = outcome.text;

    const price = PRICES.get(held.model);

    if (outcome.usage && price) {
      context.budget.spend(costOf(outcome.usage, price));
    }
  } catch (error) {
    probe.error = describeError(error);
  }

  try {
    if (!context.keepSessions) {
      await api.delete(sessionId);
    }
  } catch (error) {
    context.log(`  could not tidy session: ${describeError(error)}`);
  }

  return probe;
};

export interface RepeatProbe {
  /** Whether both requests came back with the same session. */
  sameSession: boolean | null;
  error: string | null;
}

const SETTLE_CHECKS = 40;
const SETTLE_PAUSE_MS = 500;

/** Waits for a session's turn to finish, counts its cost, and removes it. */
const settle = async (
  context: ProbeContext,
  model: string,
  sessionId: string
): Promise<void> => {
  const { sessions: api } = context.client.beta.agents;

  try {
    let found = await api.retrieve(sessionId);

    for (let check = 0; check < SETTLE_CHECKS; check += 1) {
      // The usage turns up a moment after the turn itself has finished.
      if (found.status !== "in_progress" && found.usage !== null) {
        break;
      }

      // oxlint-disable-next-line no-await-in-loop -- waiting is the point.
      await sleep(SETTLE_PAUSE_MS);
      // oxlint-disable-next-line no-await-in-loop -- waiting is the point.
      found = await api.retrieve(sessionId);
    }

    const usage = toUsage(found.usage);
    const price = PRICES.get(model);

    if (usage && price) {
      context.budget.spend(costOf(usage, price));
    }

    if (!context.keepSessions) {
      await api.delete(sessionId);
    }
  } catch (error) {
    context.log(`  could not tidy session: ${describeError(error)}`);
  }
};

/**
 * Whether asking twice for a session with one idempotency key makes one
 * session or two. Creating a session starts a turn at once, so if the key is
 * ignored, a request retried after a crash leaves a second session running.
 */
export const probeRepeatCreate = async (
  context: ProbeContext,
  model: string
): Promise<RepeatProbe> => {
  const { sessions: api } = context.client.beta.agents;
  const headers = { "Idempotency-Key": crypto.randomUUID() };
  const ids = new Set<string>();
  const probe: RepeatProbe = { error: null, sameSession: null };

  try {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      // oxlint-disable-next-line no-await-in-loop -- the second must follow the first.
      const session = await api.create(
        {
          agent: lean(model),
          environment: { type: "none" },
          input: GREETING,
          metadata: { purpose: "pikku-spike" },
          spend_control: { limit: context.budget.sessionLimitCents() },
        },
        { headers, signal: AbortSignal.timeout(context.timeoutMs) }
      );

      ids.add(session.id);
    }

    probe.sameSession = ids.size === 1;
  } catch (error) {
    probe.error = describeError(error);
  }

  for (const id of ids) {
    // oxlint-disable-next-line no-await-in-loop -- one at a time is plenty.
    await settle(context, model, id);
  }

  return probe;
};
