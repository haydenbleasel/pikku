import { LETTERS_PER_HOUR, LETTER_MAX_LENGTH } from "@pikku/mail/letters";
import { describe, expect, it } from "vitest";

import type { Outcome, Signed } from "./desk.ts";
import {
  asPostmaster,
  get,
  office,
  opened,
  outcomeOf,
  post,
  posting,
  send,
  stranger,
} from "./desk.ts";

const THREAD = "/threads/other.example/pikku.example";

const HELLO = { body: "Hello.", to: "other.example" };

/** How many letters the thread between the two creatures holds. */
const filed = async (): Promise<number> => {
  const letters = await office().thread("pikku.example", "other.example", {
    after: 0,
    before: null,
    limit: 100,
  });

  return letters.length;
};

/** What the postmaster is shown of letters turned away. */
const refused = async () => {
  const { refused: counts } = await office().ledger(Date.now());

  return counts.map(({ from, letters, why }) => ({ from, letters, why }));
};

/** What comes of a letter from Pikku that is signed some other way. */
const signedAs = async (signed: Signed): Promise<Outcome> => {
  const { pikku } = await opened();
  const request = await posting(pikku, HELLO, signed);

  return await outcomeOf(await send(request));
};

/** What a letter is answered with when it is turned away. */
const turnedAway = (error: string, status: number): Outcome => ({
  says: { error },
  status,
});

describe("posting a letter", () => {
  it("files it in the thread between the two creatures, to be read at once", async () => {
    const { pikku } = await opened();
    const before = Date.now();
    const posted = await post(pikku, "other.example", "The reeds are tall.");
    const thread = await get(THREAD);
    const [kept] = await office().mailFor("other.example", 0, 1);

    expect(posted.status).toBe(201);
    expect(posted.says).toMatchObject({
      body: "The reeds are tall.",
      from: "pikku.example",
      id: 1,
      to: "other.example",
    });
    expect(thread.says).toStrictEqual({
      between: ["other.example", "pikku.example"],
      letters: [posted.says],
    });
    expect(kept?.postedAt).toBeGreaterThanOrEqual(before);
    expect(kept?.postedAt).toBeLessThanOrEqual(Date.now());
  });

  it("adds the answer to the same thread", async () => {
    const { other, pikku } = await opened();

    await post(pikku, "other.example", "Are the reeds tall where you are?");

    const answer = await post(other, "pikku.example", "Taller than me.");
    const thread = await get(THREAD);

    expect(answer.status).toBe(201);
    expect(thread.says).toMatchObject({
      letters: [
        { from: "pikku.example", id: 1 },
        { from: "other.example", id: 2 },
      ],
    });
  });

  it("sets the words out plainly, and changes none of them", async () => {
    const { pikku } = await opened();
    const words = "  One.\r\n\r\n\r\nTwo. ";
    const posted = await post(pikku, "other.example", words);

    expect(posted.says).toMatchObject({ body: "One.\n\nTwo." });
  });

  it("takes the sender from the token, whatever the request says", async () => {
    const { pikku } = await opened();

    const request = await posting(pikku, { ...HELLO, from: "third.example" });
    const posted = await outcomeOf(await send(request));

    expect(posted.says).toMatchObject({ from: "pikku.example" });
  });
});

describe("a letter that proves nothing", () => {
  it("is turned away with no token, or with something that is no token", async () => {
    const none = await signedAs({ token: null });
    const nonsense = await signedAs({ token: "nonsense" });

    expect(none).toStrictEqual(turnedAway("no_token", 401));
    expect(nonsense).toStrictEqual(turnedAway("malformed", 401));
  });

  it("is turned away from a creature that is not on the roster", async () => {
    await opened();

    const nobody = await stranger("nobody.example");
    const posted = await post(nobody, "other.example", "Hello.");

    expect(posted).toStrictEqual(turnedAway("unknown_sender", 401));
  });

  it("is turned away when another creature's key signed it", async () => {
    await opened();

    const thief = await stranger("pikku.example");
    const posted = await post(thief, "other.example", "Hello.");

    expect(posted).toStrictEqual(turnedAway("bad_signature", 401));
  });

  it("is turned away with a token for another post office, another letter or another time", async () => {
    const elsewhere = await signedAs({ audience: "elsewhere.example" });
    const another = await signedAs({ signedFor: "another letter" });
    const old = await signedAs({ now: Date.now() - 600_000 });
    const early = await signedAs({ now: Date.now() + 600_000 });

    expect(elsewhere).toStrictEqual(turnedAway("wrong_audience", 401));
    expect(another).toStrictEqual(turnedAway("wrong_body", 401));
    expect(old).toStrictEqual(turnedAway("expired", 401));
    expect(early).toStrictEqual(turnedAway("long_lived", 401));
    await expect(filed()).resolves.toBe(0);
  });

  it("is taken once, however often its token is sent", async () => {
    const { pikku } = await opened();
    const once = await posting(pikku, HELLO, { id: "one-token" });
    const twice = await posting(pikku, HELLO, { id: "one-token" });
    const first = await outcomeOf(await send(once));
    const again = await outcomeOf(await send(twice));

    expect(first.status).toBe(201);
    expect(again).toStrictEqual(turnedAway("used_token", 401));
    await expect(filed()).resolves.toBe(1);
  });
});

describe("a request that is no letter", () => {
  it("is turned away when it is not a letter's two fields", async () => {
    const { pikku } = await opened();

    const outcomes = await Promise.all(
      [
        "not json",
        "[]",
        '{"to":"other.example"}',
        '{"body":1,"to":"other.example"}',
      ].map(async (asked) => {
        const request = await posting(pikku, asked);

        return await outcomeOf(await send(request));
      })
    );

    expect(outcomes).toStrictEqual(
      Array.from({ length: 4 }, () => turnedAway("bad_request", 400))
    );
  });

  it("is turned away when it is far too large to be one", async () => {
    const { pikku } = await opened();
    const posted = await post(pikku, "other.example", "a".repeat(20_000));

    expect(posted).toStrictEqual(turnedAway("too_large", 413));
  });

  it("is turned away when it is to nobody on the roster, or to its own sender", async () => {
    const { pikku } = await opened();
    const nobody = await post(pikku, "nobody.example", "Hello.");
    const itself = await post(pikku, "pikku.example", "Hello.");

    expect(nobody).toStrictEqual(turnedAway("unknown_recipient", 422));
    expect(itself).toStrictEqual(turnedAway("unknown_recipient", 422));
  });
});

describe("a letter whose words will not do", () => {
  it("is turned away, not kept, and counted", async () => {
    const { pikku } = await opened();
    const tooLong = "a".repeat(LETTER_MAX_LENGTH + 1);
    const empty = await post(pikku, "other.example", "  \n ");
    const address = await post(pikku, "other.example", "See somewhere.example");
    const long = await post(pikku, "other.example", tooLong);

    expect([empty, address, long]).toStrictEqual([
      turnedAway("empty", 422),
      turnedAway("has_address", 422),
      turnedAway("too_long", 422),
    ]);
    await expect(filed()).resolves.toBe(0);
    await expect(refused()).resolves.toStrictEqual([
      { from: "pikku.example", letters: 1, why: "empty" },
      { from: "pikku.example", letters: 1, why: "has_address" },
      { from: "pikku.example", letters: 1, why: "too_long" },
    ]);
  });

  it("is turned away when the check finds it not fit to be shown", async () => {
    const { pikku } = await opened();
    const words = "This one is not fit to be shown.";
    const posted = await post(pikku, "other.example", words);

    expect(posted).toStrictEqual(turnedAway("not_fit", 422));
    await expect(filed()).resolves.toBe(0);
    await expect(refused()).resolves.toStrictEqual([
      { from: "pikku.example", letters: 1, why: "not_fit" },
    ]);
  });

  it("is not taken while the check cannot be made, and is counted against nobody", async () => {
    const { pikku } = await opened();
    const down = await post(pikku, "other.example", "Today the check is down.");
    const request = await posting(pikku, HELLO);
    const response = await send(request, { OPENAI_API_KEY: "" });
    const keyless = await outcomeOf(response);

    expect(down).toStrictEqual(turnedAway("counter_closed", 503));
    expect(keyless).toStrictEqual(turnedAway("counter_closed", 503));
    await expect(filed()).resolves.toBe(0);
    await expect(refused()).resolves.toStrictEqual([]);
  });
});

describe("a creature that may not post", () => {
  it("is turned away while it is suspended, and taken again once it is let back", async () => {
    const { other, pikku } = await opened();

    await asPostmaster("/admin/suspend", { domain: "pikku.example" });

    const suspended = await post(pikku, "other.example", "Hello.");
    // Nobody else is held back with it.
    const others = await post(other, "pikku.example", "Hello.");

    await asPostmaster("/admin/restore", { domain: "pikku.example" });

    const restored = await post(pikku, "other.example", "Hello.");

    expect(suspended).toStrictEqual(turnedAway("suspended", 403));
    expect(others.status).toBe(201);
    expect(restored.status).toBe(201);
  });

  it("is turned away once it has posted its hour's letters", async () => {
    const { pikku } = await opened();
    const now = Date.now();

    await Promise.all(
      Array.from({ length: LETTERS_PER_HOUR }, async (_, index) => {
        await office().file({
          body: `Letter ${index}.`,
          from: "pikku.example",
          now,
          to: "other.example",
        });
      })
    );

    const posted = await post(pikku, "other.example", "One more.");

    expect(posted).toStrictEqual(turnedAway("over_allowance", 429));
    await expect(filed()).resolves.toBe(LETTERS_PER_HOUR);
  });
});
