import type OpenAI from "openai";
import { APIError, APIUserAbortError } from "openai";
import type {
  AgentSession,
  AgentSessionEvent,
  AgentSessionInputParam,
  AgentSessionItem,
  SessionTurnError,
} from "openai/resources/beta/agents/agents";
import type { EventStreamParams } from "openai/resources/beta/agents/sessions/events";
import type { SessionCreateParams } from "openai/resources/beta/agents/sessions/sessions";

import type { JsonObject } from "../src/server/json.ts";
import type { ModerationClient } from "../src/server/mind/moderation.ts";

/**
 * A pretend Agents API, good enough to run the mind and the paid test
 * against without spending anything. It sends the events the real API sends,
 * in the order it sends them, and keeps a note of everything it was asked.
 *
 * It only proves our own logic. Whether the real API behaves like this is
 * what the paid test is for.
 */

/** What the pretend model is shown each turn. */
export interface Asked {
  /** The words of the message. */
  text: string;
  model: string;
  /** How many turns this API has run before this one, across all sessions. */
  turn: number;
  hasImage: boolean;
  /** The names or types of the tools the session was given. */
  tools: string[];
}

/** A tool the pretend model calls, and what it calls it with. */
export interface Call {
  name: string;
  args: JsonObject;
}

/** What the pretend model does with it. */
export interface Answer {
  /** A tool to call before answering. */
  call?: Call;
  /** The closing answer. */
  text: string;
  /** Say it as commentary, and end the turn with no answer. */
  aside?: boolean;
  /**
   * Leave the answer off the stream. The session keeps it all the same, and
   * gives it to whoever reads the turn back.
   */
  unsent?: boolean;
  /** End the turn having produced nothing at all, which the real API can do. */
  nothing?: boolean;
  /** Search the web first. */
  search?: boolean;
  /** Fail the turn with this error code instead of answering. */
  fail?: SessionTurnError["code"];
}

export interface FakeOptions {
  respond: (asked: Asked) => Answer;
  /** Models the API will not run. */
  rejects?: string[];
  /** Whether asking twice with one idempotency key gives one session. */
  honoursKeys?: boolean;
  /** Input tokens one model call reads on a session's first turn. */
  baseTokens?: number;
  /** How many more each later turn reads. */
  tokensPerTurn?: number;
  /**
   * How many times a turn has to be read back before its usage is there, as
   * with the real API. Left out, the stream carries the usage, which the real
   * API does not do.
   */
  usageAfterReads?: number;
  /** When a session opened now was created, in seconds. Left out, now. */
  createdAt?: () => number;
  /** Shown each event of a turn just before it is handed over. */
  sending?: (event: AgentSessionEvent) => void;
}

/** What a request may carry besides its body. */
interface RequestOptions {
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

type InputMessage = Extract<
  AgentSessionInputParam,
  { type: "agent.session.input.message" }
>["input"];

type ToolResult = Extract<
  AgentSessionInputParam,
  { type: "agent.session.input.tool_result" }
>;

interface Waiting {
  turnId: string;
  callId: string;
  name: string;
  args: JsonObject;
  answer: Answer;
}

interface FakeSession {
  id: string;
  createdAt: number;
  metadata: Record<string, string>;
  model: string;
  tools: string[];
  limit: number | null;
  status: "idle" | "in_progress" | "requires_action";
  turns: number;
  /** A message that has been sent and not yet answered. */
  pending: InputMessage | null;
  /** A tool call that has been made and not yet finished with. */
  waiting: Waiting | null;
  results: Map<string, ToolResult>;
  input: number;
  cached: number;
  output: number;
}

export interface FakeApi {
  client: OpenAI;
  /** Every session ever opened, by ID, with its `create` request. */
  created: Map<string, SessionCreateParams>;
  /** The words of every message sent, in order. */
  messages: string[];
  results: ToolResult[];
  deleted: string[];
  cancelled: string[];
  /** The sessions that exist now. */
  open: () => string[];
}

const OUTPUT_TOKENS = 40;
const CACHED_SHARE = 0.9;

/** Some of a thing, and some of each thing inside it. */
type Part<Whole> = Whole extends readonly (infer Item)[]
  ? Part<Item>[]
  : Whole extends object
    ? { [Key in keyof Whole]?: Part<Whole[Key]> }
    : Whole;

/** Events are built from just the fields our code reads. */
export const event = (fields: Part<AgentSessionEvent>): AgentSessionEvent =>
  // SAFETY: a pretend event has only the fields our code reads, each of the
  // type the real one has, and our code touches no other.
  fields as AgentSessionEvent;

/** And so is what a session kept of a turn. */
export const item = (fields: Part<AgentSessionItem>): AgentSessionItem =>
  // SAFETY: as above. A pretend item has only the fields our code reads.
  fields as AgentSessionItem;

const wordsOf = (input: InputMessage): string =>
  input
    .flatMap((message) => message.content)
    .map((part) => (part.type === "input_text" ? part.text : ""))
    .join("");

/** A request that has already been called off fails as the real one does. */
const checkGoing = (request: RequestOptions | undefined): void => {
  if (request?.signal?.aborted) {
    throw new APIUserAbortError();
  }
};

// Hands events over one at a time, as a stream from the network would. One
// whose request is called off part-way through fails there, as the real one
// does. Each can be shown to someone just before it goes.
export const toAsync = async function* toAsync(
  events: Iterable<AgentSessionEvent>,
  request?: RequestOptions,
  sending?: (event: AgentSessionEvent) => void
): AsyncGenerator<AgentSessionEvent> {
  for (const next of events) {
    sending?.(next);
    yield next;
    checkGoing(request);
  }
};

const notFound = (what: string): APIError =>
  APIError.generate(
    404,
    { error: { code: "not_found", message: `No ${what}.` } },
    undefined,
    new Headers()
  );

/** A session may be opened with plain words in place of a message. */
const isWords = (input: SessionCreateParams["input"]): input is string =>
  typeof input === "string";

const toInput = (input: SessionCreateParams["input"]): InputMessage =>
  isWords(input)
    ? [{ content: [{ text: input, type: "input_text" }], role: "user" }]
    : (input ?? []);

/**
 * Passes a pretend set of sessions off as OpenAI's client, which is what the
 * code under test asks for. It is the one place a pretend thing is called the
 * real one: the client is a class with far more to it, and its calls give a
 * promise of its own kind, so nothing short of the real client has its type.
 *
 * A pretend moderation endpoint can be given as well, for code that checks
 * words and pictures with the same client. Without one the client has none.
 */
export const clientWith = <Sessions extends object>(
  sessions: Sessions,
  moderations?: ModerationClient["moderations"]
): OpenAI => {
  const agents = { beta: { agents: { sessions } } };

  const pretend =
    moderations === undefined ? agents : { ...agents, moderations };

  // SAFETY: the code under test reaches the client only through
  // `beta.agents.sessions` and `moderations`, and only awaits what those
  // calls give.
  // oxlint-disable-next-line anti-slop/no-chained-type-assertions -- a pretend client has no type in common with the real class, so one assertion cannot say this.
  return pretend as unknown as OpenAI;
};

export const createFakeApi = (options: FakeOptions): FakeApi => {
  const base = options.baseTokens ?? 3000;
  const growth = options.tokensPerTurn ?? 400;
  const sessions = new Map<string, FakeSession>();

  const api: Omit<FakeApi, "client"> = {
    cancelled: [],
    created: new Map(),
    deleted: [],
    messages: [],
    open: () => [...sessions.keys()],
    results: [],
  };

  /** The session each turn belongs to. */
  const turnsOf = new Map<string, string>();
  let turnsRun = 0;
  let opened = 0;
  /** The session each idempotency key made. */
  const keyed = new Map<string, string>();
  /** Usage that is not handed over until the turn has been read back. */
  const late = new Map<string, { reads: number; usage: unknown }>();
  /** What each session kept of each turn, oldest first. */
  const kept = new Map<string, AgentSessionItem[]>();

  /** Keeps an item with its turn, as a session does whether or not it is sent. */
  const keepItem = (turnId: string, fields: Part<AgentSessionItem>): void => {
    kept.set(turnId, [...(kept.get(turnId) ?? []), item(fields)]);
  };

  const find = (id: string): FakeSession => {
    const session = sessions.get(id);

    if (!session) {
      throw notFound(`session ${id}`);
    }

    return session;
  };

  const view = (session: FakeSession): Part<AgentSession> => ({
    created_at: session.createdAt,
    error: null,
    id: session.id,
    metadata: session.metadata,
    required_actions:
      session.waiting === null
        ? []
        : [
            {
              arguments: session.waiting.args,
              call_id: session.waiting.callId,
              name: session.waiting.name,
              turn_id: session.waiting.turnId,
              type: "function_call",
            },
          ],
    spend_control: { consumed: 0, limit: session.limit },
    status: session.status,
    usage: {
      input_tokens: session.input,
      input_tokens_details: { cached_tokens: session.cached },
      output_tokens: session.output,
      output_tokens_details: { reasoning_tokens: 0 },
      total_tokens: session.input + session.output,
    },
  });

  // The end of a turn: the answer, the usage, and the session going idle.
  const finishTurn = function* finishTurn(
    session: FakeSession,
    turnId: string,
    answer: Answer,
    calls: number
  ): Generator<AgentSessionEvent> {
    const perCall = base + growth * (session.turns - 1);
    const input = perCall * (calls + 1);
    const cached = session.turns === 1 ? 0 : Math.round(input * CACHED_SHARE);

    const usage = {
      input_tokens: input,
      input_tokens_details: { cached_tokens: cached },
      output_tokens: OUTPUT_TOKENS,
      output_tokens_details: { reasoning_tokens: 0 },
      total_tokens: input + OUTPUT_TOKENS,
    };

    session.input += input;
    session.cached += cached;
    session.output += OUTPUT_TOKENS;
    session.status = "idle";
    session.waiting = null;
    const shown = options.usageAfterReads === undefined ? usage : null;

    if (shown === null) {
      late.set(turnId, { reads: options.usageAfterReads ?? 0, usage });
    }

    const failed = answer.fail !== undefined;

    if (!failed && !answer.nothing) {
      const said = {
        content: [{ text: answer.text, type: "output_text" as const }],
        id: `msg_${turnId}`,
        phase: answer.aside
          ? ("commentary" as const)
          : ("final_answer" as const),
        role: "assistant" as const,
        status: "completed" as const,
        turn_id: turnId,
        type: "message" as const,
      };

      keepItem(turnId, said);

      if (!answer.unsent) {
        yield event({ item: said, type: "agent.session.turn.item.done" });
      }
    }

    yield event({
      turn: {
        error: failed ? { code: answer.fail, message: "It went wrong." } : null,
        id: turnId,
        subagent_id: null,
        usage: shown,
      },
      turn_id: turnId,
      type: failed
        ? "agent.session.turn.failed"
        : "agent.session.turn.completed",
      usage: shown,
    });
    yield event({ session: view(session), type: "agent.session.idle" });
  };

  // One whole turn, from the message to the session going idle again.
  const playTurn = function* playTurn(
    session: FakeSession,
    message: InputMessage
  ): Generator<AgentSessionEvent> {
    session.turns += 1;
    session.status = "in_progress";
    const turnId = `turn_${session.id}_${session.turns}`;
    turnsOf.set(turnId, session.id);

    const answer = options.respond({
      hasImage: message.some((part) =>
        part.content.some((content) => content.type === "input_image")
      ),
      model: session.model,
      text: wordsOf(message),
      tools: session.tools,
      turn: turnsRun,
    });

    turnsRun += 1;
    // The message that began a turn is kept with it.
    keepItem(turnId, {
      content: message.flatMap((part) => part.content),
      id: `in_${turnId}`,
      phase: null,
      role: "user",
      status: "completed",
      turn_id: turnId,
      type: "message",
    });

    yield event({
      turn: { id: turnId, subagent_id: null },
      turn_id: turnId,
      type: "agent.session.turn.created",
    });

    if (answer.search) {
      const searched = {
        action: null,
        id: `ws_${turnId}`,
        status: "completed" as const,
        turn_id: turnId,
        type: "web_search_call" as const,
      };

      keepItem(turnId, searched);
      yield event({ item: searched, type: "agent.session.turn.item.done" });
    }

    if (answer.call === undefined) {
      yield* finishTurn(session, turnId, answer, 0);

      return;
    }

    const callId = `call_${turnId}`;
    session.status = "requires_action";
    session.waiting = { ...answer.call, answer, callId, turnId };
    // A call is announced twice, and must only be answered once.
    yield event({
      item: {
        arguments: answer.call.args,
        call_id: callId,
        id: `fc_${turnId}`,
        name: answer.call.name,
        status: "completed",
        turn_id: turnId,
        type: "function_call",
      },
      type: "agent.session.turn.item.added",
    });
    yield event({
      session: view(session),
      type: "agent.session.requires_action",
    });

    if (!session.results.has(callId)) {
      throw new Error("The stream was read on before the tool was answered.");
    }

    yield* finishTurn(session, turnId, answer, 1);
  };

  // What a listener hears: the turn waiting to start, or one held up.
  const listen = function* listen(
    session: FakeSession
  ): Generator<AgentSessionEvent> {
    // A stream may open with the state of things, which is not the turn's end.
    yield event({ session: view(session), type: "agent.session.idle" });
    const { pending, waiting } = session;

    if (waiting !== null && session.results.has(waiting.callId)) {
      yield* finishTurn(session, waiting.turnId, waiting.answer, 1);

      return;
    }

    if (pending === null) {
      return;
    }

    session.pending = null;
    yield* playTurn(session, pending);
  };

  const open = function* open(
    params: SessionCreateParams
  ): Generator<AgentSessionEvent> {
    opened += 1;
    const id = `sess_${opened}`;

    const session: FakeSession = {
      cached: 0,
      createdAt: options.createdAt?.() ?? Date.now() / 1000,
      id,
      input: 0,
      limit: params.spend_control?.limit ?? null,
      metadata: params.metadata ?? {},
      model: params.agent?.model ?? "",
      output: 0,
      pending: null,
      results: new Map(),
      status: "idle",
      tools: (params.agent?.tools ?? []).map((tool) =>
        tool.type === "function" ? tool.name : tool.type
      ),
      turns: 0,
      waiting: null,
    };

    sessions.set(id, session);
    api.created.set(id, params);
    const input = toInput(params.input);
    api.messages.push(wordsOf(input));

    yield event({ session: view(session), type: "agent.session.created" });
    yield* playTurn(session, input);
  };

  const take = (session: FakeSession, input: AgentSessionInputParam): void => {
    switch (input.type) {
      case "agent.session.input.message": {
        session.pending = input.input;
        api.messages.push(wordsOf(input.input));
        break;
      }

      case "agent.session.input.tool_result": {
        session.results.set(input.call_id, input);
        api.results.push(input);
        break;
      }

      case "agent.session.input.cancel": {
        session.status = "idle";
        session.waiting = null;
        api.cancelled.push(session.id);
        break;
      }

      default: {
        break;
      }
    }
  };

  const client = clientWith({
    create: async (params: SessionCreateParams, request?: RequestOptions) => {
      await Promise.resolve();
      checkGoing(request);
      const key = request?.headers?.["Idempotency-Key"] ?? "";
      const before = options.honoursKeys ? keyed.get(key) : undefined;

      if (before !== undefined) {
        return view(find(before));
      }

      const model = params.agent?.model ?? "";

      if (options.rejects?.includes(model)) {
        throw APIError.generate(
          404,
          {
            error: {
              code: "model_not_found",
              message: `The model ${model} does not exist.`,
            },
          },
          undefined,
          new Headers()
        );
      }

      if (params.stream) {
        return toAsync(open(params), request, options.sending);
      }

      // Without a stream, the turn runs on its own and the session is
      // handed back at once.
      const events = [...open(params)];
      const id = `sess_${opened}`;
      keyed.set(key, id);

      return events.length > 0 ? view(find(id)) : null;
    },
    delete: async (id: string) => {
      await Promise.resolve();
      find(id);
      sessions.delete(id);
      api.deleted.push(id);
    },
    events: {
      create: async (
        id: string,
        params: { events: AgentSessionInputParam[] },
        request?: RequestOptions
      ) => {
        await Promise.resolve();
        checkGoing(request);
        const session = find(id);

        for (const input of params.events) {
          take(session, input);
        }
      },
      stream: async (
        id: string,
        _params?: EventStreamParams,
        request?: RequestOptions
      ) => {
        await Promise.resolve();
        checkGoing(request);

        return toAsync(listen(find(id)), request, options.sending);
      },
    },
    // Every session whose metadata has all the pairs asked for.
    list: async function* list(params?: { metadata?: Record<string, string> }) {
      await Promise.resolve();
      const wanted = Object.entries(params?.metadata ?? {});

      for (const session of sessions.values()) {
        if (wanted.every(([key, value]) => session.metadata[key] === value)) {
          yield view(session);
        }
      }
    },
    retrieve: async (id: string) => {
      await Promise.resolve();

      return view(find(id));
    },
    turns: {
      items: {
        // What a session kept of a turn. A turn goes when its session does.
        list: async function* list(
          turnId: string,
          _params?: { order?: "asc" | "desc"; session_id: string },
          request?: RequestOptions
        ) {
          await Promise.resolve();
          checkGoing(request);

          if (!sessions.has(turnsOf.get(turnId) ?? "")) {
            throw notFound(`turn ${turnId}`);
          }

          yield* kept.get(turnId) ?? [];
        },
      },
      retrieve: async (turnId: string) => {
        await Promise.resolve();

        // A turn goes when its session does.
        if (!sessions.has(turnsOf.get(turnId) ?? "")) {
          throw notFound(`turn ${turnId}`);
        }

        const waiting = late.get(turnId);

        if (!waiting) {
          return { usage: null };
        }

        waiting.reads -= 1;

        return { usage: waiting.reads <= 0 ? waiting.usage : null };
      },
    },
  });

  return { ...api, client };
};
