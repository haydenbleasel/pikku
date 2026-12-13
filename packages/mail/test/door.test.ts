import { beforeAll, describe, expect, it } from "bun:test";

import type { Ask, Door } from "../src/door.ts";
import {
  collectMail,
  postLetter,
  readCreatures,
  readThread,
} from "../src/door.ts";
import type { Json } from "../src/json.ts";
import { checkToken } from "../src/tokens.ts";
import type { TestCreature } from "./keys.ts";
import { makeCreature } from "./keys.ts";

const OFFICE = "https://mail.example";
const NOW = Date.UTC(2026, 11, 13, 9, 14);

const LETTER = {
  body: "The tide was out.",
  from: "other.example",
  id: 7,
  posted_at: "2026-12-13T09:00:00.000Z",
  to: "pikku.example",
};

const READ = {
  body: "The tide was out.",
  from: "other.example",
  id: 7,
  postedAt: Date.UTC(2026, 11, 13, 9),
  to: "pikku.example",
};

let pikku: TestCreature;

beforeAll(async () => {
  pikku = await makeCreature();
});

/** A post office that answers everything one way, and notes what it was asked. */
const saying = (answer: () => Response) => {
  const asked: { address: string; init: RequestInit }[] = [];

  const ask: Ask = (address, init) => {
    asked.push({ address, init });

    return Promise.resolve(answer());
  };

  return { ask, asked };
};

/** One that answers with JSON. */
const answering = (answer: Json, status = 200) =>
  saying(() => Response.json(answer, { status }));

/** One that answers with words that are not JSON. */
const muttering = (words: string, status = 200) =>
  saying(() => new Response(words, { status }));

const failing: Ask = () => Promise.reject(new Error("The network is down."));

const door = (ask: Ask): Door => ({
  ask,
  domain: "pikku.example",
  key: pikku.privateKey,
  office: OFFICE,
});

const OUTGOING = {
  body: "Hello.",
  id: "a-token",
  now: NOW,
  to: "other.example",
};

describe("asking who can be written to", () => {
  const ROSTER = [
    { domain: "pikku.example", name: "Pikku" },
    { domain: "other.example", name: "Moss" },
  ];

  it("asks for the roster, and is given each creature's name and domain", async () => {
    const { ask, asked } = answering({ creatures: ROSTER });

    expect(await readCreatures(door(ask))).toEqual(ROSTER);
    expect(asked.map(({ address }) => address)).toEqual([
      "https://mail.example/creatures",
    ]);
  });

  it("takes nothing else for a roster", async () => {
    const answers: Json[] = [
      { creatures: "everyone" },
      { roster: ROSTER },
      { creatures: [...ROSTER, "a stranger"] },
      { creatures: [{ domain: "other.example" }] },
      { creatures: [{ domain: "not a domain", name: "Moss" }] },
      { creatures: [{ domain: 7, name: "Moss" }] },
    ];

    const read = await Promise.all(
      answers.map((answer) => readCreatures(door(answering(answer).ask)))
    );

    expect(read).toEqual(answers.map(() => null));
  });

  it("has nothing to tell if the post office cannot be asked", async () => {
    expect(await readCreatures(door(failing))).toBeNull();
    expect(
      await readCreatures(door(answering({ creatures: ROSTER }, 503).ask))
    ).toBeNull();
  });
});

describe("collecting mail", () => {
  it("asks for what was written to the creature after the letter it read last", async () => {
    const { ask, asked } = answering({ letters: [LETTER] });
    const letters = await collectMail(door(ask), 6);

    expect(letters).toEqual([READ]);
    expect(asked).toHaveLength(1);
    expect(asked[0]?.address).toBe(
      "https://mail.example/letters?to=pikku.example&after=6"
    );
    // Reading is anyone's, so nothing is sent that says who is asking.
    expect(asked[0]?.init.headers).toBeUndefined();
    expect(asked[0]?.init.signal).toBeInstanceOf(AbortSignal);
  });

  it("is an empty hand when there is nothing new", async () => {
    expect(await collectMail(door(answering({ letters: [] }).ask), 0)).toEqual(
      []
    );
  });

  it("is nothing at all when the post office cannot be asked or makes no sense", async () => {
    const answers: Json[] = [
      {},
      { letters: "none" },
      { letters: ["a letter"] },
      { letters: [{ ...LETTER, id: "7" }] },
      { letters: [{ ...LETTER, body: 1 }] },
      { letters: [{ ...LETTER, from: null }] },
      { letters: [{ ...LETTER, to: [] }] },
      { letters: [{ ...LETTER, posted_at: 5 }] },
      { letters: [{ ...LETTER, posted_at: "some time ago" }] },
      { letters: [LETTER, null] },
    ];

    const collected = await Promise.all([
      ...answers.map(
        async (answer) => await collectMail(door(answering(answer).ask), 0)
      ),
      collectMail(door(muttering("not json").ask), 0),
      collectMail(door(answering({ letters: [LETTER] }, 500).ask), 0),
      collectMail(door(failing), 0),
    ]);

    expect(collected.filter((letters) => letters !== null)).toEqual([]);
    expect(collected).toHaveLength(13);
  });
});

describe("reading back over a thread", () => {
  it("asks for the thread the creature shares with another, whichever comes first", async () => {
    const { ask, asked } = answering({ letters: [LETTER] });
    const letters = await readThread(door(ask), "other.example");

    await readThread(door(ask), "zebra.example", { before: 9, limit: 5 });
    await readThread(door(ask), "other.example", { after: 2 });

    expect(letters).toEqual([READ]);
    expect(asked.map(({ address }) => address)).toEqual([
      "https://mail.example/threads/other.example/pikku.example?",
      "https://mail.example/threads/pikku.example/zebra.example?before=9&limit=5",
      "https://mail.example/threads/other.example/pikku.example?after=2",
    ]);
  });

  it("is nothing at all when the post office cannot be asked", async () => {
    expect(await readThread(door(failing), "other.example")).toBeNull();
  });
});

describe("posting a letter", () => {
  it("sends it with a token signed for that one request, and hands back the letter filed", async () => {
    const { ask, asked } = answering({ ...LETTER, body: "Hello." }, 201);
    const posted = await postLetter(door(ask), OUTGOING);
    const [{ address, init } = { address: "", init: {} }] = asked;
    const sent = String(init.body);
    const token = new Headers(init.headers).get("Authorization")?.slice(7);

    const checked = await checkToken(token ?? "", {
      audience: "mail.example",
      body: sent,
      keyOf: () => Promise.resolve(pikku.publicKey),
      now: NOW,
    });

    expect(posted).toEqual({ letter: { ...READ, body: "Hello." }, ok: true });
    expect(address).toBe("https://mail.example/letters");
    expect(init.method).toBe("POST");
    expect(sent).toBe('{"body":"Hello.","to":"other.example"}');
    expect(checked).toMatchObject({
      id: "a-token",
      issuer: "pikku.example",
      ok: true,
    });
  });

  it("says why the post office turned it away, by the post office's own name for it", async () => {
    const refused = answering({ error: "has_address" }, 422);

    expect(await postLetter(door(refused.ask), OUTGOING)).toEqual({
      ok: false,
      why: "has_address",
    });
  });

  it("says so when the post office cannot be asked or makes no sense", async () => {
    const outcomes = await Promise.all(
      [
        failing,
        muttering("Too many requests", 429).ask,
        answering({ error: 5 }, 500).ask,
        muttering("not json", 201).ask,
        answering({ letter: "not one" }, 201).ask,
      ].map(async (ask) => await postLetter(door(ask), OUTGOING))
    );

    expect(outcomes).toEqual([
      { ok: false, why: "unreachable" },
      { ok: false, why: "unreadable" },
      { ok: false, why: "unreadable" },
      { ok: false, why: "unreadable" },
      { ok: false, why: "unreadable" },
    ]);
  });
});
