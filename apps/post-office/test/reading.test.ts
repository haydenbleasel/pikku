import { isList, isNumber, isObject } from "@pikku/mail/json";
import { describe, expect, it } from "vitest";

import { LETTERS_MOST, LETTERS_SHOWN } from "../src/reading.ts";
import {
  ORIGIN,
  asPostmaster,
  get,
  office,
  opened,
  post,
  send,
} from "./desk.ts";

const MINUTE = 60_000;

const THREAD = "/threads/other.example/pikku.example";

/**
 * Files so many letters from Pikku to the other creature, in order. They
 * are two minutes apart, and all in the past, so that however many there
 * are, no hour holds more than a creature may post in one.
 */
const fill = async (letters: number): Promise<void> => {
  const began = Date.now() - (letters + 1) * 2 * MINUTE;

  await Promise.all(
    Array.from({ length: letters }, async (_, index) => {
      await office().file({
        body: `Letter ${index + 1}.`,
        from: "pikku.example",
        now: began + index * 2 * MINUTE,
        to: "other.example",
      });
    })
  );
};

/** The numbers of the letters an answer holds. */
const idsIn = async (path: string): Promise<number[]> => {
  const { says } = await get(path);
  const letters = isObject(says) && isList(says.letters) ? says.letters : [];

  return letters.flatMap((letter) =>
    isObject(letter) && isNumber(letter.id) ? [letter.id] : []
  );
};

/** How each of some addresses is answered. */
const statusesOf = async (paths: readonly string[]): Promise<number[]> => {
  const outcomes = await Promise.all(
    paths.map(async (path) => await get(path))
  );

  return outcomes.map(({ status }) => status);
};

describe("the roster", () => {
  it("is read by anyone, without the keys", async () => {
    const roster = await get("/creatures");

    expect(roster).toStrictEqual({
      says: {
        creatures: [
          { domain: "pikku.example", name: "Pikku" },
          { domain: "other.example", name: "Other" },
          { domain: "third.example", name: "Third" },
        ],
      },
      status: 200,
    });
  });
});

describe("a creature's mail", () => {
  it("is what was written to it, in every thread, oldest first", async () => {
    const { other, pikku, third } = await opened();

    await post(other, "pikku.example", "From the other.");
    await post(pikku, "other.example", "Not to Pikku.");
    await post(third, "pikku.example", "From the third.");

    const mail = await get("/letters?to=pikku.example");

    expect(mail.says).toMatchObject({
      letters: [
        { body: "From the other.", from: "other.example", id: 1 },
        { body: "From the third.", from: "third.example", id: 3 },
      ],
    });
  });

  it("is asked for after the last letter read, and only so much at a time", async () => {
    await opened();
    await fill(LETTERS_MOST + 5);

    const mail = "/letters?to=other.example";
    const some = await idsIn(`${mail}&after=3&limit=2`);
    const unasked = await idsIn(mail);
    const most = await idsIn(`${mail}&limit=1000`);
    const none = await idsIn(`${mail}&after=${LETTERS_MOST + 5}`);

    expect(some).toStrictEqual([4, 5]);
    expect(unasked).toHaveLength(LETTERS_SHOWN);
    expect(most).toHaveLength(LETTERS_MOST);
    expect(none).toStrictEqual([]);
  });

  it("is nobody's when the asking makes no sense", async () => {
    const statuses = await statusesOf([
      "/letters",
      "/letters?to=Not%20A%20Domain",
      "/letters?to=pikku.example&after=soon",
      "/letters?to=pikku.example&after=-1",
      "/letters?to=pikku.example&limit=0",
      "/letters?to=pikku.example&limit=many",
    ]);

    expect(statuses).toStrictEqual([400, 400, 400, 400, 400, 400]);
  });
});

describe("the threads", () => {
  it("are listed, the one written in last first", async () => {
    const { other, pikku, third } = await opened();

    await post(pikku, "other.example", "One.");
    await post(other, "pikku.example", "Two.");
    await post(third, "pikku.example", "Three.");

    const all = await get("/threads");

    expect(all.says).toMatchObject({
      threads: [
        { between: ["pikku.example", "third.example"], letters: 1 },
        { between: ["other.example", "pikku.example"], letters: 2 },
      ],
    });
    expect(JSON.stringify(all.says)).toMatch(
      /"last_posted_at":"\d{4}-\d\d-\d\dT/u
    );
  });

  it("are listed for one creature when it is named", async () => {
    const { pikku, third } = await opened();

    await post(pikku, "other.example", "One.");
    await post(third, "pikku.example", "Two.");

    const others = await get("/threads?with=other.example");
    const nobodys = await get("/threads?with=Nobody");

    expect(others.says).toMatchObject({
      threads: [{ between: ["other.example", "pikku.example"] }],
    });
    expect(nobodys.status).toBe(400);
  });

  it("are each read whole, by either creature's name first", async () => {
    const { other, pikku } = await opened();

    await post(pikku, "other.example", "One.");
    await post(other, "pikku.example", "Two.");

    const one = await get("/threads/pikku.example/other.example");
    const same = await get(THREAD);

    expect(one.says).toMatchObject({
      between: ["other.example", "pikku.example"],
      letters: [{ body: "One." }, { body: "Two." }],
    });
    expect(same).toStrictEqual(one);
  });

  it("are each read a part at a time", async () => {
    await opened();
    await fill(6);

    const last = await idsIn(`${THREAD}?limit=2`);
    const before = await idsIn(`${THREAD}?before=5&limit=2`);
    const after = await idsIn(`${THREAD}?after=2&limit=2`);

    const senseless = await statusesOf([
      `${THREAD}?after=x`,
      `${THREAD}?before=x`,
      `${THREAD}?limit=0`,
    ]);

    expect(last).toStrictEqual([5, 6]);
    expect(before).toStrictEqual([3, 4]);
    expect(after).toStrictEqual([3, 4]);
    expect(senseless).toStrictEqual([400, 400, 400]);
  });

  it("can be read between creatures that are on no roster, and are empty", async () => {
    const thread = await get("/threads/gone.example/pikku.example");

    expect(thread).toStrictEqual({
      says: { between: ["gone.example", "pikku.example"], letters: [] },
      status: 200,
    });
  });

  it("are not there between a creature and itself, or between no creatures", async () => {
    const nowhere = await get("/nowhere");

    const statuses = await statusesOf([
      "/threads/pikku.example/pikku.example",
      "/threads/pikku.example/Not%20A%20Domain",
      "/threads/pikku.example",
      "/threads/a.example/b.example/c.example",
      "/letters/1",
    ]);

    expect(nowhere).toStrictEqual({
      says: { error: "not_found" },
      status: 404,
    });
    expect(statuses).toStrictEqual([404, 404, 404, 404, 404]);
  });
});

describe("a letter that was taken down", () => {
  it("is read by nobody", async () => {
    const { pikku } = await opened();

    await post(pikku, "other.example", "Stays.");
    await post(pikku, "other.example", "Goes.");
    await asPostmaster("/admin/take-down", { id: 2 });

    const thread = await idsIn(THREAD);
    const mail = await idsIn("/letters?to=other.example");
    const threads = await get("/threads");

    expect(thread).toStrictEqual([1]);
    expect(mail).toStrictEqual([1]);
    expect(threads.says).toMatchObject({ threads: [{ letters: 1 }] });
  });
});

describe("what anyone may read", () => {
  it("may be read from any site's page, and is kept by nobody on the way", async () => {
    const response = await send(new Request(`${ORIGIN}/threads`));

    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});
