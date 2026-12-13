import OpenAI from "openai";

import { PRICES } from "../../src/server/mind/cost.ts";
import type { TurnKind } from "./brief.ts";
import { TURN_KINDS } from "./brief.ts";
import { createBudget } from "./budget.ts";
import { rehearse } from "./rehearsal.ts";
import { summarise } from "./report.ts";

/**
 * The same rehearsal, run inside the Workers runtime, to find out whether
 * the `openai` package's streaming works there. It is a development tool:
 * it has its own Wrangler config, is never deployed, and answers only on
 * this machine.
 *
 *   bun run spike:worker
 *   curl "http://localhost:8799/run?budget=0.5"
 */

interface Env {
  OPENAI_API_KEY?: string;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** However it is asked, one request never does or spends more than this. */
const MOST_TURNS = 20;
const MOST_DOLLARS = 2;

const DEFAULT_TURNS = 5;
const TURNS_PER_DAY = 5000;

const refuse = (message: string, status = 400): Response =>
  Response.json({ error: message }, { status });

const TURN_KIND_NAMES = new Set<string>(TURN_KINDS);

const isTurnKind = (value: string): value is TurnKind =>
  TURN_KIND_NAMES.has(value);

export default {
  fetch: async (request: Request, env: Env): Promise<Response> => {
    const url = new URL(request.url);

    if (!LOCAL_HOSTS.has(url.hostname) || url.pathname !== "/run") {
      return refuse("Not found.", 404);
    }

    const apiKey = env.OPENAI_API_KEY ?? "";

    if (apiKey === "") {
      return refuse("OPENAI_API_KEY is not set. Put it in .dev.vars.");
    }

    const model = url.searchParams.get("model") ?? "gpt-6-luna";
    const kind = url.searchParams.get("kind") ?? "tool";
    const dollars = Number(url.searchParams.get("budget"));
    const turns = Number(url.searchParams.get("turns") ?? DEFAULT_TURNS);
    const price = PRICES.get(model);

    if (!price) {
      return refuse(`No price is known for "${model}".`);
    }

    if (!isTurnKind(kind)) {
      return refuse(`"${kind}" is not a kind of turn.`);
    }

    if (!(dollars > 0 && dollars <= MOST_DOLLARS)) {
      return refuse(`Add ?budget=<dollars>, up to ${MOST_DOLLARS}.`);
    }

    if (!(turns >= 1 && turns <= MOST_TURNS)) {
      return refuse(`turns must be from 1 to ${MOST_TURNS}.`);
    }

    const lines: string[] = [];

    const rehearsal = await rehearse({
      budget: createBudget(dollars),
      client: new OpenAI({ apiKey, maxRetries: 0 }),
      effort: "low",
      keepSessions: false,
      log: (line) => {
        lines.push(line);
      },
      model,
      price,
      rotateAtTokens: 20_000,
      kind,
      timeoutMs: 60_000,
      turns: Math.floor(turns),
    });

    return Response.json({
      log: lines,
      runtime: navigator.userAgent,
      summary: summarise(rehearsal, TURNS_PER_DAY),
      turns: rehearsal.samples,
    });
  },
};
