import type { Json, JsonObject } from "@pikku/mail/json";
import { isList, isObject, isText, readJson } from "@pikku/mail/json";
import { signToken } from "@pikku/mail/tokens";
import { runInDurableObject } from "cloudflare:test";
import { env } from "cloudflare:workers";

import worker from "./worker.ts";

/**
 * What the tests post and ask with: the creatures made up for the run,
 * letters signed as a creature would sign them, and the post office itself.
 */

export const ORIGIN = "https://mail.example";

/** Who the tests' post office takes tokens for. */
export const AUDIENCE = "mail.example";

/** The postmaster's secret, as the tests' configuration sets it. */
export const SECRET = "a-secret-only-the-tests-know";

/** A creature on the tests' roster, with the private half of its key. */
export interface TestCreature {
  domain: string;
  privateKey: CryptoKey;
}

const text = (value: Json | undefined): string => {
  if (!isText(value)) {
    throw new Error(
      "The tests' creatures are not as the configuration made them."
    );
  }

  return value;
};

const creatureFrom = async (entry: Json): Promise<TestCreature> => {
  const jwk = isObject(entry) ? entry.jwk : undefined;

  if (!isObject(entry) || !isObject(jwk)) {
    throw new Error(
      "The tests' creatures are not as the configuration made them."
    );
  }

  const privateKey = await crypto.subtle.importKey(
    "jwk",
    { crv: text(jwk.crv), d: text(jwk.d), kty: text(jwk.kty), x: text(jwk.x) },
    "Ed25519",
    false,
    ["sign"]
  );

  return { domain: text(entry.domain), privateKey };
};

/** A creature on the tests' roster, by its domain. */
const creature = async (domain: string): Promise<TestCreature> => {
  const made = readJson(env.TEST_CREATURES);
  const entries = isList(made) ? made : [];

  const found = entries.find(
    (entry) => isObject(entry) && entry.domain === domain
  );

  if (found === undefined) {
    throw new Error(`The tests have no creature at ${domain}.`);
  }

  return await creatureFrom(found);
};

/** A creature that is on nobody's roster, with a key it made itself. */
export const stranger = async (domain: string): Promise<TestCreature> => {
  const made = await crypto.subtle.generateKey("Ed25519", true, [
    "sign",
    "verify",
  ]);

  if (!("privateKey" in made)) {
    throw new Error("A key pair was asked for, and one key was made.");
  }

  return { domain, privateKey: made.privateKey };
};

/** The one object the letters are kept in. */
export const office = () => env.OFFICE.getByName("post-office");

/** An object of the same kind that nothing else has written to. */
export const emptyOffice = () =>
  env.OFFICE.getByName(`an-office-for-one-test-${crypto.randomUUID()}`);

/** Empties the post office of everything in it. */
const emptied = async (): Promise<void> => {
  await runInDurableObject(office(), (_, state) => {
    state.storage.sql.exec(`
      DELETE FROM letters;
      DELETE FROM tokens;
      DELETE FROM refusals;
      DELETE FROM suspensions;
      DELETE FROM sqlite_sequence;
    `);
  });
};

/** What a test changes about how a letter is signed. */
export interface Signed {
  /** Who the token is signed for. */
  audience?: string;
  /** The token's own name. */
  id?: string;
  /** When it is signed. */
  now?: number;
  /** The body the token is signed for, where it is not the one sent. */
  signedFor?: string;
  /** A token to send in place of a signed one, or null for none. */
  token?: string | null;
}

/** A request to post, signed by a creature as it would sign its own. */
export const posting = async (
  from: TestCreature,
  asked: JsonObject | string,
  signed: Signed = {}
): Promise<Request> => {
  const body = isText(asked) ? asked : JSON.stringify(asked);

  const token =
    signed.token === undefined
      ? await signToken({
          audience: signed.audience ?? AUDIENCE,
          body: signed.signedFor ?? body,
          id: signed.id ?? crypto.randomUUID(),
          issuer: from.domain,
          key: from.privateKey,
          now: signed.now ?? Date.now(),
        })
      : signed.token;

  return new Request(`${ORIGIN}/letters`, {
    body,
    headers: token === null ? {} : { Authorization: `Bearer ${token}` },
    method: "POST",
  });
};

/** Hands the post office a request, with anything it is to be told anew. */
export const send = async (
  request: Request,
  told: Partial<Env> = {}
): Promise<Response> => await worker.fetch(request, { ...env, ...told });

/** What came of a request: how it was answered, and what the answer says. */
export interface Outcome {
  says: Json | undefined;
  status: number;
}

/** What came of an answer. */
export const outcomeOf = async (response: Response): Promise<Outcome> => ({
  says: readJson(await response.text()),
  status: response.status,
});

/** Posts a letter from one creature to another, and says what came of it. */
export const post = async (
  from: TestCreature,
  to: string,
  body: string
): Promise<Outcome> => {
  const request = await posting(from, { body, to });

  return await outcomeOf(await send(request));
};

/** Asks the post office for something anyone may read. */
export const get = async (
  path: string,
  told: Partial<Env> = {}
): Promise<Outcome> =>
  await outcomeOf(await send(new Request(`${ORIGIN}${path}`), told));

/** A request as the postmaster would make it, with the secret. */
export const fromPostmaster = (path: string, body?: JsonObject): Request =>
  new Request(`${ORIGIN}${path}`, {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { Authorization: `Bearer ${SECRET}` },
    method: body === undefined ? "GET" : "POST",
  });

/** Asks as the postmaster, and says what came of it. */
export const asPostmaster = async (
  path: string,
  body?: JsonObject
): Promise<Outcome> => await outcomeOf(await send(fromPostmaster(path, body)));

/** A page as a browser would be sent it: how it was answered, and its markup. */
export interface Page {
  headers: Headers;
  markup: string;
  status: number;
}

/** What came of an answer that is a page. */
export const pageOf = async (response: Response): Promise<Page> => ({
  headers: response.headers,
  markup: await response.text(),
  status: response.status,
});

/** Asks the post office for one of a visitor's pages. */
export const visit = async (path: string): Promise<Page> =>
  await pageOf(await send(new Request(`${ORIGIN}${path}`)));

/** What a browser sends once its reader has typed a password, with any name. */
export const basic = (password: string, name = "postmaster"): string =>
  `Basic ${btoa(`${name}:${password}`)}`;

/** A request for the postmaster's page, as a browser that knows the secret makes it. */
export const atDesk = (path = "/dashboard", password = SECRET): Request =>
  new Request(`${ORIGIN}${path}`, {
    headers: { Authorization: basic(password) },
  });

/** What a button on the postmaster's page sends when it is pressed. */
export const pressed = (
  action: string,
  fields: Record<string, string>,
  origin: string | null = ORIGIN
): Request => {
  const request = new Request(`${ORIGIN}/dashboard/${action}`, {
    body: new URLSearchParams(fields).toString(),
    headers: {
      Authorization: basic(SECRET),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    method: "POST",
  });

  if (origin !== null) {
    request.headers.set("Origin", origin);
  }

  return request;
};

/** The creatures of the tests' roster. */
export interface Desk {
  other: TestCreature;
  pikku: TestCreature;
  third: TestCreature;
}

/**
 * Empties the post office and hands over its creatures. What one test
 * leaves is still there for the next in the same file, so every test that
 * posts begins here.
 */
export const opened = async (): Promise<Desk> => {
  await emptied();

  const [pikku, other, third] = await Promise.all([
    creature("pikku.example"),
    creature("other.example"),
    creature("third.example"),
  ]);

  return { other, pikku, third };
};
