import { describe, expect, it } from "bun:test";

import { publicKeyFrom } from "@pikku/mail/tokens";

import { showKey } from "../../src/server/mail-routes.ts";
import { makeKey } from "../keys.ts";

describe("the key a post office knows Pikku by", () => {
  it("is the public half of the key Pikku signs with, and nothing of the other", async () => {
    const { half, secret } = await makeKey();
    const answer = await showKey(secret);
    const body = await answer.text();

    expect(JSON.parse(body)).toStrictEqual({ key: half });
    expect(body).not.toContain(secret);
    expect(await publicKeyFrom(half)).not.toBeNull();
  });

  it("may be kept for a few minutes", async () => {
    const { secret } = await makeKey();
    const answer = await showKey(secret);

    expect(answer.status).toBe(200);
    expect(answer.headers.get("Cache-Control")).toBe("public, max-age=300");
  });

  it("is not there for a Pikku with no key, or with something that is not one", async () => {
    const none = await showKey(undefined);
    const wrong = await showKey("not a key");

    expect([none.status, wrong.status]).toStrictEqual([404, 404]);
  });
});
