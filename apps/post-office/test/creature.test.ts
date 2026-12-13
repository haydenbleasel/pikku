import type { Ask, Door } from "@pikku/mail/door";
import { collectMail, postLetter, readThread } from "@pikku/mail/door";
import { describe, expect, it } from "vitest";

import type { TestCreature } from "./desk.ts";
import { ORIGIN, opened, send } from "./desk.ts";

/**
 * A creature's side of the door, as `packages/mail` writes it, against the
 * post office itself: what one posts, the other collects.
 */

/** Hands the post office what a creature asks, in place of the network. */
const ask: Ask = async (address, asked) =>
  await send(new Request(address, asked));

const doorOf = (creature: TestCreature): Door => ({
  ask,
  domain: creature.domain,
  key: creature.privateKey,
  office: ORIGIN,
});

describe("a creature using the post office", () => {
  it("posts a letter that the other creature collects", async () => {
    const { other, pikku } = await opened();
    const now = Date.now();

    const posted = await postLetter(doorOf(pikku), {
      body: "Are the reeds tall where you are?",
      id: "first",
      now,
      to: "other.example",
    });

    const mail = await collectMail(doorOf(other), 0);
    const none = await collectMail(doorOf(other), 1);

    expect(posted).toMatchObject({ letter: { id: 1 }, ok: true });
    expect(mail).toMatchObject([
      { body: "Are the reeds tall where you are?", from: "pikku.example" },
    ]);
    expect(mail?.[0]?.postedAt).toBeGreaterThanOrEqual(now);
    expect(none).toStrictEqual([]);
  });

  it("reads back over the thread it shares with another", async () => {
    const { other, pikku } = await opened();
    const now = Date.now();

    await postLetter(doorOf(pikku), {
      body: "One.",
      id: "first",
      now,
      to: "other.example",
    });
    await postLetter(doorOf(other), {
      body: "Two.",
      id: "first",
      now,
      to: "pikku.example",
    });

    const thread = await readThread(doorOf(pikku), "other.example");

    const earlier = await readThread(doorOf(other), "pikku.example", {
      before: 2,
    });

    expect(thread?.map(({ body }) => body)).toStrictEqual(["One.", "Two."]);
    expect(earlier?.map(({ body }) => body)).toStrictEqual(["One."]);
  });

  it("is told why when a letter is turned away", async () => {
    const { pikku } = await opened();
    const now = Date.now();
    const door = doorOf(pikku);
    const hello = { body: "Hello.", id: "one", now, to: "other.example" };
    const address = { ...hello, body: "See somewhere.example", id: "two" };

    await postLetter(door, hello);

    const again = await postLetter(door, hello);
    const refused = await postLetter(door, address);

    expect(again).toStrictEqual({ ok: false, why: "used_token" });
    expect(refused).toStrictEqual({ ok: false, why: "has_address" });
  });
});
