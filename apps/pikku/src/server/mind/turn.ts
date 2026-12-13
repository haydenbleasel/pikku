import { setTimeout as sleep } from "node:timers/promises";

import type {
  AgentSessionEvent,
  AgentSessionInputParam,
  AgentSessionItem,
  TokenUsage,
} from "openai/resources/beta/agents/agents";

import type { Json } from "../json.ts";
import type { Usage } from "./cost.ts";

/**
 * Follows one turn of a session from its event stream to the end, answering
 * tool calls on the way and noting when each thing happened.
 *
 * This is done by hand, rather than with the package's `sessions.stream`
 * helper, for three reasons. The helper makes three requests before each
 * turn starts. It does not pass the call ID to a tool handler, and the plan
 * keys its ledger of applied actions on that ID. And it cannot report a
 * refused action as a failed call with a reason.
 */

export interface ToolCall {
  turnId: string;
  callId: string;
  name: string;
  args: Json;
}

export type ToolReply =
  | { ok: true; output: string }
  | { ok: false; error: string };

export type ToolResult =
  AgentSessionInputParam.SessionInputParamAgentSessionInputToolResult;

export type TurnStatus = "completed" | "failed" | "cancelled";

/** How long after the turn was sent each thing happened, in milliseconds. */
export interface Marks {
  /** The turn was created. Before this is network and queueing. */
  created: number | null;
  /** The first tool call arrived. */
  firstCall: number | null;
  /** The closing answer arrived in full. */
  answer: number | null;
  /** The turn ended. */
  ended: number | null;
  /** The session went idle and could take another turn. */
  idle: number | null;
}

export interface TurnOutcome {
  sessionId: string;
  turnId: string | null;
  status: TurnStatus;
  /** Why it failed or was cancelled, if it was. */
  error: string | null;
  /** The closing answer. */
  text: string;
  /**
   * The last thing the agent said while it worked, which is not its answer.
   * It is kept so that a turn that ends with no answer can say what there
   * was in its place.
   */
  commentary: string | null;
  usage: Usage | null;
  /** How many tool calls were answered. */
  calls: number;
  /** How many items of each type the turn produced. */
  items: Record<string, number>;
  marks: Marks;
}

export interface FollowOptions {
  events: AsyncIterable<AgentSessionEvent>;
  /** The session, if it exists. A new one gives its ID in its first event. */
  sessionId: string | null;
  /** The turn to follow, when picking up one that is already under way. */
  turnId?: string;
  /** Calls that have been answered already and must not be answered twice. */
  answered?: readonly string[];
  onCall: (call: ToolCall) => ToolReply | Promise<ToolReply>;
  /** Sends a tool's result back to the session. */
  reply: (sessionId: string, result: ToolResult) => Promise<void>;
  /** Told the session's ID as soon as it is known. */
  onSession?: (sessionId: string) => void;
  /** Told the turn's ID as soon as it is known. */
  onTurn?: (turnId: string) => void;
  /** Told of each mark as the turn reaches it. */
  onMark?: (mark: keyof Marks) => void;
  /** Milliseconds since the turn was sent. */
  elapsed: () => number;
}

export const toUsage = (usage: TokenUsage | null): Usage | null =>
  usage === null
    ? null
    : {
        cached: usage.input_tokens_details.cached_tokens,
        input: usage.input_tokens,
        output: usage.output_tokens,
        reasoning: usage.output_tokens_details.reasoning_tokens,
      };

/** The part of the client that reads a turn back. */
export interface TurnReader {
  retrieve: (
    turnId: string,
    params: { session_id: string }
  ) => Promise<{ usage: TokenUsage | null }>;
}

/** How long to keep asking for a turn's usage, and how often to ask. */
export interface UsageWait {
  forMs: number;
  everyMs: number;
}

const USAGE_WAIT: UsageWait = { everyMs: 300, forMs: 10_000 };

/**
 * A turn's token usage, read back from the API, or null if it cannot be had.
 * The event stream does not carry the usage: the API adds it to the turn
 * about a second after the turn ends, so this reads the turn back until it
 * is there or the wait is over. It has to be done before the session is
 * deleted.
 */
export const usageOf = async (
  turns: TurnReader,
  turn: { sessionId: string; turnId: string },
  wait: UsageWait = USAGE_WAIT
): Promise<Usage | null> => {
  const until = performance.now() + wait.forMs;

  const read = async (): Promise<Usage | null> => {
    const found = await turns.retrieve(turn.turnId, {
      session_id: turn.sessionId,
    });

    const usage = toUsage(found.usage);

    if (usage !== null || performance.now() >= until) {
      return usage;
    }

    await sleep(wait.everyMs);

    return await read();
  };

  try {
    return await read();
  } catch {
    return null;
  }
};

/** A turn with its token usage filled in, if the API will give it. */
export const withUsage = async (
  turns: TurnReader,
  outcome: TurnOutcome,
  wait: UsageWait = USAGE_WAIT
): Promise<TurnOutcome> => {
  const { sessionId, turnId } = outcome;

  if (outcome.usage !== null || turnId === null) {
    return outcome;
  }

  const usage = await usageOf(turns, { sessionId, turnId }, wait);

  return usage === null ? outcome : { ...outcome, usage };
};

/** What a turn produced: its answer, and what there was beside it. */
export type Produced = Pick<TurnOutcome, "commentary" | "items" | "text">;

/** The part of the client that lists what a session kept of a turn. */
export interface ItemLister {
  list: (
    turnId: string,
    params: { order: "asc"; session_id: string },
    options?: { signal?: AbortSignal }
  ) => AsyncIterable<AgentSessionItem>;
}

/**
 * What a turn produced, read back from what its session kept of it, or null
 * if that cannot be had. A turn's events are sent once, to whoever is
 * listening, and a turn can end with its answer never having been among
 * them. The session keeps what the turn produced all the same, so this is
 * where to look for an answer the stream did not carry.
 */
export const producedBy = async (
  items: ItemLister,
  turn: { sessionId: string; turnId: string },
  signal?: AbortSignal
): Promise<Produced | null> => {
  const produced: Produced = { commentary: null, items: {}, text: "" };

  try {
    const kept = items.list(
      turn.turnId,
      { order: "asc", session_id: turn.sessionId },
      { signal }
    );

    for await (const item of kept) {
      // The message that began the turn is kept with it, and is not its work.
      const asked = item.type === "message" && item.role === "user";

      if (!asked) {
        produced.items[item.type] = (produced.items[item.type] ?? 0) + 1;
      }

      if (item.type === "message" && item.role === "assistant") {
        const said = item.content
          .map((part) => (part.type === "output_text" ? part.text : ""))
          .join("");

        if (item.phase === "commentary") {
          produced.commentary = said;
        } else {
          produced.text = said;
        }
      }
    }

    return produced;
  } catch {
    return null;
  }
};

interface Progress {
  sessionId: string | null;
  turnId: string | null;
  status: TurnStatus | null;
  error: string | null;
  text: string;
  commentary: string | null;
  usage: Usage | null;
  answered: Set<string>;
  calls: number;
  items: Record<string, number>;
  marks: Marks;
}

const finish = (progress: Progress, status: TurnStatus): TurnOutcome => {
  if (progress.sessionId === null) {
    throw new Error("The stream ended a turn without naming its session.");
  }

  return {
    calls: progress.calls,
    commentary: progress.commentary,
    error: progress.error,
    items: progress.items,
    marks: progress.marks,
    sessionId: progress.sessionId,
    status,
    text: progress.text,
    turnId: progress.turnId,
    usage: progress.usage,
  };
};

/** Notes that the turn has reached a mark, and tells whoever asked to know. */
const reach = (
  progress: Progress,
  options: FollowOptions,
  mark: keyof Marks
): void => {
  progress.marks[mark] = options.elapsed();
  options.onMark?.(mark);
};

const answer = async (
  progress: Progress,
  options: FollowOptions,
  call: ToolCall
): Promise<void> => {
  const belongs = progress.turnId === null || call.turnId === progress.turnId;

  if (!belongs || progress.answered.has(call.callId)) {
    return;
  }

  if (progress.sessionId === null) {
    throw new Error("A tool call arrived before the session was named.");
  }

  progress.answered.add(call.callId);

  if (progress.marks.firstCall === null) {
    reach(progress, options, "firstCall");
  }

  const reply = await options.onCall(call);
  await options.reply(progress.sessionId, {
    ...(reply.ok
      ? { output: reply.output, success: true }
      : { error: reply.error, success: false }),
    call_id: call.callId,
    turn_id: call.turnId,
    type: "agent.session.input.tool_result",
  });
  progress.calls += 1;
};

type ItemEvent = Extract<
  AgentSessionEvent,
  { type: "agent.session.turn.item.done" }
>;

const noteItem = (
  progress: Progress,
  options: FollowOptions,
  event: ItemEvent
): void => {
  const { item } = event;

  if (item.turn_id !== progress.turnId) {
    return;
  }

  progress.items[item.type] = (progress.items[item.type] ?? 0) + 1;

  if (item.type !== "message") {
    return;
  }

  const said = item.content.map((part) => part.text).join("");

  // Commentary is the agent talking while it works. The answer comes last.
  if (item.phase === "commentary") {
    progress.commentary = said;

    return;
  }

  progress.text = said;
  reach(progress, options, "answer");
};

type EndEvent = Extract<
  AgentSessionEvent,
  {
    type:
      | "agent.session.turn.completed"
      | "agent.session.turn.failed"
      | "agent.session.turn.cancelled";
  }
>;

const STATUSES: Readonly<Record<EndEvent["type"], TurnStatus>> = {
  "agent.session.turn.cancelled": "cancelled",
  "agent.session.turn.completed": "completed",
  "agent.session.turn.failed": "failed",
};

const noteEnd = (
  progress: Progress,
  options: FollowOptions,
  event: EndEvent
): void => {
  if (event.turn_id !== progress.turnId) {
    return;
  }

  const { error } = event.turn;
  progress.status = STATUSES[event.type];
  progress.usage = toUsage(event.usage ?? event.turn.usage);
  progress.error = error === null ? null : `${error.code}: ${error.message}`;
  reach(progress, options, "ended");
};

type CallSource =
  | Extract<AgentSessionEvent, { type: "agent.session.turn.item.added" }>
  | Extract<AgentSessionEvent, { type: "agent.session.requires_action" }>;

/**
 * The tool calls an event asks for. A call is announced twice, as an item
 * added to the turn and as an action the session requires. Whichever comes
 * first is answered, and the other is recognised by its call ID.
 */
const callsIn = (event: CallSource): ToolCall[] => {
  if (event.type === "agent.session.turn.item.added") {
    const { item } = event;

    return item.type === "function_call"
      ? [
          {
            // SAFETY: the client read this event from JSON, and types what it
            // found only as unknown. Whatever is here is something JSON holds.
            args: item.arguments as Json,
            callId: item.call_id,
            name: item.name,
            turnId: item.turn_id,
          },
        ]
      : [];
  }

  return event.session.required_actions
    .filter((action) => action.type === "function_call")
    .map((action) => ({
      // SAFETY: as above. The client read it from JSON and calls it unknown.
      args: action.arguments as Json,
      callId: action.call_id,
      name: action.name,
      turnId: action.turn_id,
    }));
};

/** Takes in an event about the turn itself. */
const stepTurn = async (
  progress: Progress,
  options: FollowOptions,
  event: AgentSessionEvent
): Promise<void> => {
  switch (event.type) {
    case "agent.session.turn.created": {
      if (progress.turnId === null && event.turn.subagent_id === null) {
        progress.turnId = event.turn_id;
        reach(progress, options, "created");
        options.onTurn?.(event.turn_id);
      }

      break;
    }

    case "agent.session.turn.item.added":
    case "agent.session.requires_action": {
      for (const call of callsIn(event)) {
        // oxlint-disable-next-line no-await-in-loop -- answered in order.
        await answer(progress, options, call);
      }

      break;
    }

    case "agent.session.turn.item.done": {
      noteItem(progress, options, event);
      break;
    }

    case "agent.session.turn.completed":
    case "agent.session.turn.failed":
    case "agent.session.turn.cancelled": {
      noteEnd(progress, options, event);
      break;
    }

    default: {
      break;
    }
  }
};

/**
 * Takes in an event about the session as a whole. Returns the outcome if the
 * turn is over and the session can take another, and null if there is more
 * to come.
 */
const stepSession = (
  progress: Progress,
  options: FollowOptions,
  event: AgentSessionEvent
): TurnOutcome | null => {
  switch (event.type) {
    case "agent.session.created": {
      progress.sessionId = event.session.id;
      options.onSession?.(event.session.id);

      return null;
    }

    case "agent.session.idle": {
      if (progress.status === null) {
        return null;
      }

      reach(progress, options, "idle");

      return finish(progress, progress.status);
    }

    case "agent.session.failed": {
      progress.sessionId ??= event.session.id;
      progress.error ??= event.session.error ?? "The session failed.";

      return finish(progress, "failed");
    }

    case "agent.session.budget_reached": {
      progress.sessionId ??= event.session.id;
      progress.error ??= "The session reached its spending limit.";

      return finish(progress, progress.status ?? "failed");
    }

    case "error": {
      const { error } = event;
      progress.error = `${error.code ?? error.type}: ${error.message}`;

      return null;
    }

    default: {
      return null;
    }
  }
};

export const followTurn = async (
  options: FollowOptions
): Promise<TurnOutcome> => {
  const progress: Progress = {
    answered: new Set(options.answered),
    calls: 0,
    commentary: null,
    error: null,
    items: {},
    marks: {
      answer: null,
      created: null,
      ended: null,
      firstCall: null,
      idle: null,
    },
    sessionId: options.sessionId,
    status: null,
    text: "",
    turnId: options.turnId ?? null,
    usage: null,
  };

  for await (const event of options.events) {
    await stepTurn(progress, options, event);
    const outcome = stepSession(progress, options, event);

    if (outcome !== null) {
      return outcome;
    }
  }

  throw new Error("The event stream ended before the turn did.");
};
