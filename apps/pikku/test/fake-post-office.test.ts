import { describe, expect, it } from "bun:test";

import type { Door } from "@pikku/mail/door";
import { collectMail, postLetter, readCreatures } from "@pikku/mail/door";

import { createFakeOffice } from "./fake-post-office.ts";
import { makeKey } from "./keys.ts";

const OFFICE = "https://mail.example";
const ME = "pikku.example";
const OTHER = "other.example";

/** A pretend post office with two creatures on it, and one's way in. */
const setUp = async () => {
  const { half, key } = await makeKey();

  const office = createFakeOffice(OFFICE, [
    { domain: ME, key: half, name: "Pikku" },
    { domain: OTHER, name: "Moss" },
  ]);

  const door: Door = { ask: office.ask, domain: ME, key, office: OFFICE };

  return { door, office };
};

/** A letter to post, with a token of a name of its own. */
const outgoing = (id: string, to: string = OTHER) => ({
  body: "Dear Moss.",
  id,
  now: Date.now(),
  to,
});

describe("the pretend post office", () => {
  it("says who is on its roster, without their keys", async () => {
    const { door, office } = await setUp();

    expect(await readCreatures(door)).toStrictEqual([
      { domain: ME, name: "Pikku" },
      { domain: OTHER, name: "Moss" },
    ]);
    expect(office.sent).toStrictEqual([{ method: "GET", path: "/creatures" }]);
  });

  it("hands a creature what was written to it after the letter it names", async () => {
    const { door, office } = await setUp();
    const first = office.write(OTHER, ME, "One.");
    office.write(ME, OTHER, "Not to Pikku.");
    office.write(OTHER, ME, "Two.");
    const letters = await collectMail(door, first);

    expect(letters?.map(({ body, from }) => ({ body, from }))).toStrictEqual([
      { body: "Two.", from: OTHER },
    ]);
    expect(office.sent[0]?.path).toBe(`/letters?to=${ME}&after=${first}`);
  });

  it("hands over fifty letters at most", async () => {
    const { door, office } = await setUp();

    for (let count = 0; count < 60; count += 1) {
      office.write(OTHER, ME, `Letter ${count}.`);
    }

    expect(await collectMail(door, 0)).toHaveLength(50);
  });

  it("files a letter signed with the key its roster has for the sender", async () => {
    const { door, office } = await setUp();
    const posted = await postLetter(door, outgoing("one"));

    expect(posted).toMatchObject({
      letter: { body: "Dear Moss.", from: ME, id: 1, to: OTHER },
      ok: true,
    });
    expect(office.letters).toHaveLength(1);
  });

  it("takes a token once", async () => {
    const { door, office } = await setUp();
    await postLetter(door, outgoing("one"));

    expect(await postLetter(door, outgoing("one"))).toStrictEqual({
      ok: false,
      why: "used_token",
    });
    expect(office.letters).toHaveLength(1);
  });

  it("turns away a letter from a creature it has no key for, or with no token", async () => {
    const { door, office } = await setUp();
    const stranger = { ...door, domain: OTHER };

    const bare = await office.ask(`${OFFICE}/letters`, {
      body: "{}",
      method: "POST",
    });

    expect(await postLetter(stranger, outgoing("one", ME))).toStrictEqual({
      ok: false,
      why: "unknown_sender",
    });
    expect(bare.status).toBe(401);
    expect(office.letters).toHaveLength(0);
  });

  it("turns away a letter to nobody on the roster", async () => {
    const { door, office } = await setUp();

    expect(
      await postLetter(door, outgoing("one", "nobody.example"))
    ).toStrictEqual({ ok: false, why: "unknown_recipient" });
    expect(office.letters).toHaveLength(0);
  });

  it("has nothing at any other address", async () => {
    const { office } = await setUp();
    const answer = await office.ask(`${OFFICE}/threads`, {});

    expect(answer.status).toBe(404);
  });

  it("answers the next request as it is told to, in words or in JSON", async () => {
    const { door, office } = await setUp();
    office.answerNext(503, "Not now.");
    office.answerNext(200, { creatures: [] });
    office.answerNext(429);

    expect(await readCreatures(door)).toBeNull();
    expect(await readCreatures(door)).toStrictEqual([]);
    expect(await postLetter(door, outgoing("one"))).toStrictEqual({
      ok: false,
      why: "unreadable",
    });
  });

  it("can be out of reach altogether", async () => {
    const { door, office } = await setUp();
    office.down = true;

    expect(await readCreatures(door)).toBeNull();
    expect(await postLetter(door, outgoing("one"))).toStrictEqual({
      ok: false,
      why: "unreachable",
    });
    expect(office.sent).toHaveLength(2);
  });
});
