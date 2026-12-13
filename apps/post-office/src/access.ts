/**
 * Who may make the postmaster's requests: whoever carries the secret, and
 * nobody at all until one worth the name has been set.
 */

/**
 * A secret shorter than this is treated as none at all, so that a guessable
 * one cannot open anything.
 */
export const SECRET_MIN_LENGTH = 16;

/** Whether the postmaster's requests are there, and whether this one may be made. */
export type Access = "off" | "denied" | "allowed";

const BEARER = /^Bearer (?<given>.+)$/u;

/** What a request carries as a bearer, if it carries one. */
export const bearerOf = (authorization: string | null): string | null =>
  BEARER.exec(authorization ?? "")?.groups?.given ?? null;

const digest = async (text: string): Promise<Uint8Array> =>
  new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))
  );

/**
 * Checks the secret a request carries. Both are hashed first, so that how
 * long the comparison takes says nothing about how close a guess was.
 */
export const accessFor = async (
  authorization: string | null,
  secret: string | undefined
): Promise<Access> => {
  if (secret === undefined || secret.length < SECRET_MIN_LENGTH) {
    return "off";
  }

  const given = bearerOf(authorization);

  if (given === null) {
    return "denied";
  }

  const [mine, theirs] = await Promise.all([digest(secret), digest(given)]);
  // Every byte is looked at, wherever the first difference is.
  let different = 0;

  for (const [index, byte] of mine.entries()) {
    different += byte === theirs[index] ? 0 : 1;
  }

  return different === 0 ? "allowed" : "denied";
};
