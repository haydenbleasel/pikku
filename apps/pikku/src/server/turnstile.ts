import { readRecord } from "./json.ts";

/**
 * The check that a gift comes from a person and not a script, made with
 * Cloudflare Turnstile. The visitor's browser gets a token from the widget,
 * and the token is only worth anything once Cloudflare has confirmed it here.
 */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** Cloudflare's own limit on how long a token can be. */
const TOKEN_MAX_LENGTH = 2048;
const VERIFY_LIMIT_MS = 5000;

/**
 * Cloudflare publishes secret keys for testing that pass, or fail, whatever
 * the token. They are for a developer's own machine and nowhere else.
 */
const TEST_SECRET = /^[123]x0{31}AA$/u;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Whether a request's host is a developer's own machine. */
export const isLocalHost = (host: string): boolean =>
  LOCAL_HOSTS.has(host) ||
  host.endsWith(".localhost") ||
  host.endsWith(".test");

export interface TurnstileKeys {
  /** The public key, which the visitor's browser shows the widget with. */
  site: string;
  secret: string;
}

/** Cloudflare's own keys for testing, which pass whatever the visitor does. */
export const TEST_KEYS: TurnstileKeys = {
  secret: "1x0000000000000000000000000000000AA",
  site: "1x00000000000000000000AA",
};

/**
 * The keys to check visitors with: the ones that were set, if both were. On
 * a developer's own machine with none set, Cloudflare's testing keys. Null
 * otherwise, and then nobody can be checked.
 */
export const keysFor = (
  site: string | undefined,
  secret: string | undefined,
  host: string
): TurnstileKeys | null => {
  if (site && secret) {
    return { secret, site };
  }

  return isLocalHost(host) ? TEST_KEYS : null;
};

export type Checked = { ok: true } | { ok: false; why: string };

export interface TurnstileCheck {
  secret: string;
  /** What the widget gave the visitor's browser. */
  token: string;
  /** The visitor's address, if it is known. */
  ip: string | null;
  /** The host the request was made to, without a port. */
  host: string;
  /** How to ask Cloudflare. It is here so that the tests need not. */
  send?: typeof fetch;
}

/** What Cloudflare is asked. The address goes only if it is known. */
interface Question {
  response: string;
  secret: string;
  remoteip?: string;
}

const no = (why: string): Checked => ({ ok: false, why });

/**
 * Asks Cloudflare whether a token is good. Anything other than a clear yes
 * is a no: a missing token, a failure to reach Cloudflare, or a testing key
 * in use anywhere but on a developer's own machine.
 */
export const checkTurnstile = async (
  check: TurnstileCheck
): Promise<Checked> => {
  if (check.token === "" || check.token.length > TOKEN_MAX_LENGTH) {
    return no("There was no proof of a person.");
  }

  if (TEST_SECRET.test(check.secret) && !isLocalHost(check.host)) {
    return no("The check is set up for testing only.");
  }

  const question: Question = { response: check.token, secret: check.secret };

  if (check.ip !== null) {
    question.remoteip = check.ip;
  }

  try {
    const response = await (check.send ?? fetch)(VERIFY_URL, {
      body: JSON.stringify(question),
      headers: { "Content-Type": "application/json" },
      method: "POST",
      signal: AbortSignal.timeout(VERIFY_LIMIT_MS),
    });

    const answer = readRecord(await response.text()) ?? {};

    if (answer.success === true) {
      return { ok: true };
    }

    const codes = Array.isArray(answer["error-codes"])
      ? answer["error-codes"].join(", ")
      : "";

    return no(`The check did not pass${codes === "" ? "" : ` (${codes})`}.`);
  } catch {
    return no("The check could not be made.");
  }
};
