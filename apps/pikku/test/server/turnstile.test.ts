import { describe, expect, it } from "bun:test";

import type { JsonObject } from "../../src/server/json.ts";
import {
  TEST_KEYS,
  checkTurnstile,
  isLocalHost,
  keysFor,
} from "../../src/server/turnstile.ts";

const REAL_SECRET = "0x4AAAAAAA-not-a-real-secret";
const TEST_SECRET = "1x0000000000000000000000000000000AA";

interface Sent {
  url: string;
  body: Record<string, string>;
}

/** Stands in for Cloudflare, and keeps what it was asked. */
const cloudflare =
  (answer: JsonObject, sent: Sent[] = []): typeof fetch =>
  (input, init) => {
    // The check sends its question as JSON: an object of strings.
    const body: Sent["body"] = JSON.parse(String(init?.body));
    sent.push({ body, url: String(input) });

    return Promise.resolve(Response.json(answer));
  };

/** Cloudflare when it cannot be reached. */
const down: typeof fetch = () => Promise.reject(new Error("No route."));

/** Cloudflare when it answers with something that is not JSON. */
const odd: typeof fetch = () => Promise.resolve(new Response("<html>"));

const check = (overrides: Partial<Parameters<typeof checkTurnstile>[0]>) =>
  checkTurnstile({
    host: "pikku.world",
    ip: "203.0.113.7",
    secret: REAL_SECRET,
    token: "a-token",
    ...overrides,
  });

describe("the check that a gift comes from a person", () => {
  it("passes when Cloudflare says so, and tells it who is asking", async () => {
    const sent: Sent[] = [];
    const result = await check({ send: cloudflare({ success: true }, sent) });

    expect(result).toStrictEqual({ ok: true });
    expect(sent).toStrictEqual([
      {
        body: {
          remoteip: "203.0.113.7",
          response: "a-token",
          secret: REAL_SECRET,
        },
        url: "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      },
    ]);
  });

  it("fails when Cloudflare says no, and says why", async () => {
    const send = cloudflare({
      "error-codes": ["timeout-or-duplicate"],
      success: false,
    });

    await expect(check({ send })).resolves.toStrictEqual({
      ok: false,
      why: "The check did not pass (timeout-or-duplicate).",
    });
  });

  it("fails without asking when there is no token, or one too long", async () => {
    const sent: Sent[] = [];
    const send = cloudflare({ success: true }, sent);

    await expect(check({ send, token: "" })).resolves.toMatchObject({
      ok: false,
    });
    await expect(
      check({ send, token: "x".repeat(2049) })
    ).resolves.toMatchObject({ ok: false });
    expect(sent).toHaveLength(0);
  });

  it("fails if Cloudflare cannot be reached, or answers with nonsense", async () => {
    await expect(check({ send: down })).resolves.toStrictEqual({
      ok: false,
      why: "The check could not be made.",
    });
    await expect(check({ send: odd })).resolves.toMatchObject({ ok: false });
  });

  it("takes a testing key only on a developer's own machine", async () => {
    const sent: Sent[] = [];
    const send = cloudflare({ success: true }, sent);
    const live = await check({ secret: TEST_SECRET, send });
    const local = await check({ host: "localhost", secret: TEST_SECRET, send });

    expect(live).toStrictEqual({
      ok: false,
      why: "The check is set up for testing only.",
    });
    expect(local).toStrictEqual({ ok: true });
    expect(sent).toHaveLength(1);
  });
});

describe("a developer's own machine", () => {
  it("is told from a real site by its host", () => {
    expect(
      ["localhost", "127.0.0.1", "[::1]", "pikku.localhost", "pikku.test"].map(
        (host) => isLocalHost(host)
      )
    ).toStrictEqual([true, true, true, true, true]);
    expect(
      ["pikku.world", "localhost.pikku.world", "example.com"].map((host) =>
        isLocalHost(host)
      )
    ).toStrictEqual([false, false, false]);
  });
});

describe("the keys visitors are checked with", () => {
  it("are the ones that were set, wherever the site is", () => {
    const set = { secret: REAL_SECRET, site: "0x4AAAAAAA-site" };

    expect(keysFor(set.site, set.secret, "pikku.world")).toStrictEqual(set);
    expect(keysFor(set.site, set.secret, "localhost")).toStrictEqual(set);
  });

  it("are Cloudflare's testing keys on a developer's own machine with none set", () => {
    expect(keysFor(undefined, undefined, "localhost")).toBe(TEST_KEYS);
    expect(keysFor("0x4AAAAAAA-site", undefined, "pikku.test")).toBe(TEST_KEYS);
    expect(TEST_KEYS.secret).toBe(TEST_SECRET);
  });

  it("are not there at all on a real site until both are set", () => {
    expect(keysFor(undefined, undefined, "pikku.world")).toBeNull();
    expect(keysFor("0x4AAAAAAA-site", "", "pikku.world")).toBeNull();
    expect(keysFor(undefined, REAL_SECRET, "pikku.world")).toBeNull();
  });
});
