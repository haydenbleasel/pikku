/**
 * How a creature proves a letter is its own. It signs a short-lived token
 * with a key that never leaves it, and the post office checks the token
 * against the other half of the key, which is in the roster for anyone to
 * read. Nothing secret is ever sent or kept by the post office.
 *
 * A token is a JWT signed with Ed25519. It says who signed it, who it is
 * for, when it stops counting, which one request it goes with and a name of
 * its own, so that it can be taken once and never again.
 */

import { bytesOf, fromBase64Url, toBase64Url } from "./base64url.ts";
import type { Json, JsonObject } from "./json.ts";
import { isNumber, isObject, isText, readJson } from "./json.ts";
import { isDomain } from "./threads.ts";

/** How long a token may have left to run, in seconds. */
export const TOKEN_MAX_AGE_SECONDS = 300;

/** How far two clocks may disagree before a token is taken to run too long. */
const LEEWAY_SECONDS = 60;

const SECOND_MS = 1000;

/** The curve the keys are on, as the Web Crypto API names it. */
const CURVE = "Ed25519";

/** The same, as a token's header names it. */
const ALGORITHM = "EdDSA";

/** How many bytes the public half of a key is. */
export const PUBLIC_KEY_BYTES = 32;

/** A token's own name: short, and of nothing a header or an address minds. */
const TOKEN_ID = /^[A-Za-z0-9_-]{1,64}$/u;

/** Which of a token's three parts is which. */
const PARTS = 3;

const sha256 = async (text: string): Promise<string> =>
  toBase64Url(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytesOf(text)))
  );

const written = (value: JsonObject): string =>
  toBase64Url(bytesOf(JSON.stringify(value)));

/** What a creature signs a token with, and for. */
export interface Signing {
  /** Who the token is for: the post office's own domain. */
  audience: string;
  /** The body of the one request the token goes with, exactly as sent. */
  body: string;
  /** A name no other token of this creature's has had. */
  id: string;
  /** The creature's own domain. */
  issuer: string;
  /** The private half of the creature's key. */
  key: CryptoKey;
  /** The moment of signing, in milliseconds. */
  now: number;
}

/** Signs a token for one request. It goes in the `Authorization` header. */
export const signToken = async (signing: Signing): Promise<string> => {
  const issued = Math.floor(signing.now / SECOND_MS);

  const unsigned = [
    written({ alg: ALGORITHM, typ: "JWT" }),
    written({
      aud: signing.audience,
      body_sha256: await sha256(signing.body),
      exp: issued + TOKEN_MAX_AGE_SECONDS,
      iat: issued,
      iss: signing.issuer,
      jti: signing.id,
    }),
  ].join(".");

  const signature = await crypto.subtle.sign(
    CURVE,
    signing.key,
    bytesOf(unsigned)
  );

  return `${unsigned}.${toBase64Url(new Uint8Array(signature))}`;
};

/**
 * The public half of a key, from the text the roster holds it as: its 32
 * bytes in base64url. Null if the text is not 32 bytes. Any 32 bytes are
 * taken for a key, and those that are no key at all check no signature.
 */
export const publicKeyFrom = async (
  text: string
): Promise<CryptoKey | null> => {
  const bytes = fromBase64Url(text);

  return bytes?.length === PUBLIC_KEY_BYTES
    ? await crypto.subtle.importKey("raw", bytes, CURVE, true, ["verify"])
    : null;
};

/**
 * The public half of a key, worked out from the private half as a creature
 * keeps it, and written as the roster holds it. A creature has to serve its
 * public half from its own domain, and with this it need be given only the
 * one half, so the two can never disagree. Null if the text is no private
 * key.
 */
export const publicHalfOf = async (text: string): Promise<string | null> => {
  const bytes = fromBase64Url(text);

  if (bytes === null) {
    return null;
  }

  try {
    const key = await crypto.subtle.importKey("pkcs8", bytes, CURVE, true, [
      "sign",
    ]);

    // The `x` of an Ed25519 key written as a JWK is its public half.
    const halves = await crypto.subtle.exportKey("jwk", key);

    return halves instanceof ArrayBuffer ? null : (halves.x ?? null);
  } catch {
    return null;
  }
};

/**
 * The private half of a key, from the text a creature keeps it as: the key
 * in the form called PKCS #8, in base64url. Null if the text is no such
 * key. It can sign and do nothing else, and cannot be read back out.
 */
export const privateKeyFrom = async (
  text: string
): Promise<CryptoKey | null> => {
  const bytes = fromBase64Url(text);

  if (bytes === null) {
    return null;
  }

  try {
    return await crypto.subtle.importKey("pkcs8", bytes, CURVE, false, [
      "sign",
    ]);
  } catch {
    return null;
  }
};

/** What a token is checked against. */
export interface Against {
  /** Who the token has to be for. */
  audience: string;
  /** The body of the request the token came with, exactly as it arrived. */
  body: string;
  /** The public half of a creature's key, if the creature is known. */
  keyOf: (domain: string) => Promise<CryptoKey | null>;
  /** The moment of checking, in milliseconds. */
  now: number;
}

/** Why a token does not count. */
export type TokenFault =
  | "bad_signature"
  | "expired"
  | "long_lived"
  | "malformed"
  | "unknown_sender"
  | "wrong_audience"
  | "wrong_body";

/** Who signed a token, or why it does not count. */
export type Checked =
  | { ok: true; expiresAt: number; id: string; issuer: string }
  | { ok: false; why: TokenFault };

/** One part of a token, read as the JSON object it is written as. */
const readPart = (part: string): JsonObject | null => {
  const bytes = fromBase64Url(part);

  if (bytes === null) {
    return null;
  }

  const read: Json | undefined = readJson(new TextDecoder().decode(bytes));

  return isObject(read) ? read : null;
};

/** What a token says of itself, before any of it is believed. */
interface Claims {
  audience: string;
  bodyHash: string;
  expires: number;
  id: string;
  issuer: string;
}

const readClaims = (payload: JsonObject): Claims | null => {
  const { aud, body_sha256: bodyHash, exp, iss, jti } = payload;

  if (
    !isText(aud) ||
    !isText(bodyHash) ||
    !isNumber(exp) ||
    !isText(iss) ||
    !isText(jti)
  ) {
    return null;
  }

  return isDomain(iss) && TOKEN_ID.test(jti)
    ? { audience: aud, bodyHash, expires: exp, id: jti, issuer: iss }
    : null;
};

/** A token taken apart: what it says, and what was signed to say it. */
interface Opened {
  claims: Claims;
  signature: Uint8Array<ArrayBuffer>;
  signed: string;
}

const open = (token: string): Opened | null => {
  const parts = token.split(".");
  const [head = "", body = "", tail = ""] = parts;
  const header = readPart(head);
  const payload = readPart(body);
  const signature = fromBase64Url(tail);

  if (
    parts.length !== PARTS ||
    header?.alg !== ALGORITHM ||
    payload === null ||
    signature === null
  ) {
    return null;
  }

  const claims = readClaims(payload);

  return claims === null
    ? null
    : { claims, signature, signed: `${head}.${body}` };
};

/** What is wrong with what a token says, once its signature has held. */
const faultIn = async (
  claims: Claims,
  against: Against
): Promise<TokenFault | null> => {
  const now = against.now / SECOND_MS;

  if (claims.expires <= now) {
    return "expired";
  }

  // However long its signer says it has been running, a token with more
  // than this left to run could be kept and used long after.
  if (claims.expires > now + TOKEN_MAX_AGE_SECONDS + LEEWAY_SECONDS) {
    return "long_lived";
  }

  if (claims.audience !== against.audience) {
    return "wrong_audience";
  }

  return claims.bodyHash === (await sha256(against.body)) ? null : "wrong_body";
};

/**
 * Checks a token. The creature it names has to be known, the signature has
 * to be that creature's, and only then is anything else it says looked at.
 * Whether it has been taken before is for whoever keeps count to say: its
 * name and the moment it stops counting are handed back for that.
 */
export const checkToken = async (
  token: string,
  against: Against
): Promise<Checked> => {
  const opened = open(token);

  if (opened === null) {
    return { ok: false, why: "malformed" };
  }

  const { claims, signature, signed } = opened;
  const key = await against.keyOf(claims.issuer);

  if (key === null) {
    return { ok: false, why: "unknown_sender" };
  }

  if (!(await crypto.subtle.verify(CURVE, key, signature, bytesOf(signed)))) {
    return { ok: false, why: "bad_signature" };
  }

  const fault = await faultIn(claims, against);

  return fault === null
    ? {
        expiresAt: claims.expires * SECOND_MS,
        id: claims.id,
        issuer: claims.issuer,
        ok: true,
      }
    : { ok: false, why: fault };
};
