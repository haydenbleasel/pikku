import { beforeAll, describe, expect, it } from "bun:test";

import { bytesOf, toBase64Url } from "../src/base64url.ts";
import type { JsonObject } from "../src/json.ts";
import type { Against, Checked, Signing } from "../src/tokens.ts";
import {
  TOKEN_MAX_AGE_SECONDS,
  checkToken,
  privateKeyFrom,
  publicHalfOf,
  publicKeyFrom,
  signToken,
} from "../src/tokens.ts";
import type { TestCreature } from "./keys.ts";
import { makeCreature } from "./keys.ts";

const OFFICE = "mail.example";
const NOW = Date.UTC(2026, 11, 13, 9, 14);
const BODY = '{"to":"other.example","body":"Hello."}';
const SECOND = 1000;

let pikku: TestCreature;
let stranger: TestCreature;

beforeAll(async () => {
  pikku = await makeCreature();
  stranger = await makeCreature();
});

const signing = (changes: Partial<Signing> = {}): Signing => ({
  audience: OFFICE,
  body: BODY,
  id: "token-1",
  issuer: "pikku.example",
  key: pikku.privateKey,
  now: NOW,
  ...changes,
});

const against = (changes: Partial<Against> = {}): Against => ({
  audience: OFFICE,
  body: BODY,
  keyOf: (domain) =>
    Promise.resolve(domain === "pikku.example" ? pikku.publicKey : null),
  now: NOW,
  ...changes,
});

const part = (value: JsonObject): string =>
  toBase64Url(bytesOf(JSON.stringify(value)));

const HEADER: JsonObject = { alg: "EdDSA", typ: "JWT" };

/** A token that says whatever it is told to, signed with Pikku's key. */
const forged = async (
  payload: JsonObject,
  header: JsonObject = HEADER
): Promise<string> => {
  const unsigned = `${part(header)}.${part(payload)}`;

  const signature = await crypto.subtle.sign(
    "Ed25519",
    pikku.privateKey,
    bytesOf(unsigned)
  );

  return `${unsigned}.${toBase64Url(new Uint8Array(signature))}`;
};

/** What the check makes of each of some tokens. */
const checkEach = async (tokens: readonly string[]): Promise<Checked[]> =>
  await Promise.all(
    tokens.map(async (token) => await checkToken(token, against()))
  );

const CLAIMS: JsonObject = {
  aud: OFFICE,
  body_sha256: "47DEQpj8HBSa-_TImW-5JCeuQeRkm5NMpJWZG3hSuFU",
  exp: NOW / SECOND + 60,
  iss: "pikku.example",
  jti: "token-1",
};

describe("a token", () => {
  it("says who signed it, its name and when it stops counting", async () => {
    const token = await signToken(signing());

    expect(await checkToken(token, against())).toEqual({
      expiresAt: NOW + TOKEN_MAX_AGE_SECONDS * SECOND,
      id: "token-1",
      issuer: "pikku.example",
      ok: true,
    });
  });

  it("counts until the moment it expires, and not after", async () => {
    const token = await signToken(signing());
    const end = NOW + TOKEN_MAX_AGE_SECONDS * SECOND;

    expect(await checkToken(token, against({ now: end - 1 }))).toMatchObject({
      ok: true,
    });
    expect(await checkToken(token, against({ now: end }))).toEqual({
      ok: false,
      why: "expired",
    });
  });

  it("does not count from a creature nobody knows", async () => {
    const token = await signToken(signing({ issuer: "nobody.example" }));

    expect(await checkToken(token, against())).toEqual({
      ok: false,
      why: "unknown_sender",
    });
  });

  it("does not count when another creature's key signed it", async () => {
    const token = await signToken(signing({ key: stranger.privateKey }));

    expect(await checkToken(token, against())).toEqual({
      ok: false,
      why: "bad_signature",
    });
  });

  it("does not count once anything in it has been changed", async () => {
    const token = await signToken(signing());
    const [head = "", , tail = ""] = token.split(".");
    const changed = part({ ...CLAIMS, iss: "pikku.example", jti: "token-2" });

    expect(await checkToken(`${head}.${changed}.${tail}`, against())).toEqual({
      ok: false,
      why: "bad_signature",
    });
  });

  it("does not count for another post office", async () => {
    const token = await signToken(signing({ audience: "other.example" }));

    expect(await checkToken(token, against())).toEqual({
      ok: false,
      why: "wrong_audience",
    });
  });

  it("does not count for another letter", async () => {
    const token = await signToken(signing());

    expect(await checkToken(token, against({ body: `${BODY} ` }))).toEqual({
      ok: false,
      why: "wrong_body",
    });
  });

  it("does not count with longer left to run than a token may have", async () => {
    const soon = NOW / SECOND + TOKEN_MAX_AGE_SECONDS + 60;

    expect(
      await checkToken(await forged({ ...CLAIMS, exp: soon }), against())
    ).toEqual({ ok: false, why: "wrong_body" });
    expect(
      await checkToken(await forged({ ...CLAIMS, exp: soon + 1 }), against())
    ).toEqual({ ok: false, why: "long_lived" });
  });

  it("does not count when it is not a token at all", async () => {
    const good = await signToken(signing());
    const [head = "", body = "", tail = ""] = good.split(".");

    const checked = await checkEach([
      "",
      "not a token",
      `${head}.${body}`,
      `${head}.${body}.${tail}.more`,
      `${head}.${body}.not base64!`,
      `not base64!.${body}.${tail}`,
      `${head}.${toBase64Url(bytesOf("not json"))}.${tail}`,
      `${head}.${toBase64Url(bytesOf("[1]"))}.${tail}`,
    ]);

    expect(checked).toHaveLength(8);

    for (const result of checked) {
      expect(result).toEqual({ ok: false, why: "malformed" });
    }
  });

  it("does not count when it is signed some other way", async () => {
    const token = await forged(CLAIMS, { alg: "none", typ: "JWT" });

    expect(await checkToken(token, against())).toEqual({
      ok: false,
      why: "malformed",
    });
  });

  it("does not count with anything missing or of the wrong kind", async () => {
    const tokens = await Promise.all(
      [
        { ...CLAIMS, aud: [OFFICE] },
        { ...CLAIMS, body_sha256: 1 },
        { ...CLAIMS, exp: "soon" },
        { ...CLAIMS, iss: 1 },
        { ...CLAIMS, jti: 1 },
        { ...CLAIMS, iss: "Not A Domain" },
        { ...CLAIMS, jti: "" },
        { ...CLAIMS, jti: "a name with spaces" },
        { ...CLAIMS, jti: "a".repeat(65) },
      ].map(async (payload) => await forged(payload))
    );

    const checked = await checkEach(tokens);

    expect(checked).toHaveLength(9);

    for (const result of checked) {
      expect(result).toEqual({ ok: false, why: "malformed" });
    }
  });
});

describe("a key from the roster", () => {
  it("is read from its 32 bytes", async () => {
    const key = await publicKeyFrom(pikku.written);
    const token = await signToken(signing());

    expect(key).not.toBeNull();
    expect(
      await checkToken(token, against({ keyOf: () => Promise.resolve(key) }))
    ).toMatchObject({ ok: true });
  });

  it("is not read from anything else", async () => {
    expect(await publicKeyFrom("")).toBeNull();
    expect(await publicKeyFrom("not base64!")).toBeNull();
    expect(await publicKeyFrom(pikku.written.slice(4))).toBeNull();
    expect(await publicKeyFrom(`${pikku.written}AAAA`)).toBeNull();
  });
});

describe("a key as a creature keeps it", () => {
  it("is read from the text it was written out as, and signs as the key it is", async () => {
    const written = await crypto.subtle.exportKey("pkcs8", pikku.privateKey);
    const key = await privateKeyFrom(toBase64Url(new Uint8Array(written)));

    expect(key).not.toBeNull();

    const token = await signToken(signing({ key: key ?? stranger.privateKey }));

    expect(await checkToken(token, against())).toMatchObject({ ok: true });
    // It signs, and cannot be read back out of where it is kept.
    expect(key?.extractable).toBe(false);
    expect(key?.usages).toEqual(["sign"]);
  });

  it("is not read from anything else", async () => {
    expect(await privateKeyFrom("")).toBeNull();
    expect(await privateKeyFrom("not base64!")).toBeNull();
    // The public half is no private half.
    expect(await privateKeyFrom(pikku.written)).toBeNull();
  });
});

describe("the public half of a key, from the private half", () => {
  it("is the half the roster holds, so a creature need keep only the one", async () => {
    const written = await crypto.subtle.exportKey("pkcs8", pikku.privateKey);

    expect(await publicHalfOf(toBase64Url(new Uint8Array(written)))).toBe(
      pikku.written
    );
  });

  it("is not worked out from anything else", async () => {
    expect(await publicHalfOf("")).toBeNull();
    expect(await publicHalfOf("not base64!")).toBeNull();
    expect(await publicHalfOf(pikku.written)).toBeNull();
  });
});
