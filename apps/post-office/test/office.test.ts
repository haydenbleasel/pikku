import { LETTERS_PER_HOUR } from "@pikku/mail/letters";
import { describe, expect, it } from "vitest";

import type { Page } from "../src/office.ts";
import { LEDGER_DAYS } from "../src/office.ts";
import { emptyOffice } from "./desk.ts";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 13, 9, 0);
const TODAY = Date.UTC(2026, 11, 13);

/** The first of the days the postmaster is shown. */
const FIRST_DAY = TODAY - (LEDGER_DAYS - 1) * DAY;

/** A moment after the hour's letters of a busy office were posted. */
const SOON = NOW + LETTERS_PER_HOUR;

const PIKKU = "pikku.example";
const OTHER = "other.example";
const THIRD = "third.example";

const letter = (from: string, to: string, body: string, now = NOW) => ({
  body,
  from,
  now,
  to,
});

const asking = (from: string, tokenId: string, now = NOW) => ({
  expiresAt: now + 1000,
  from,
  now,
  tokenId,
});

const LATEST: Page = { after: null, before: null, limit: 10 };

/** An office in which Pikku has written so many letters to the other creature. */
const officeWith = async (letters: number) => {
  const office = emptyOffice();

  await Promise.all(
    Array.from({ length: letters }, async (_, index) => {
      await office.file(
        letter(PIKKU, OTHER, `Letter ${index + 1}.`, NOW + index)
      );
    })
  );

  return office;
};

describe("a thread", () => {
  it("holds every letter between two creatures, either way, in order", async () => {
    const office = emptyOffice();
    const first = await office.file(letter(PIKKU, OTHER, "Hello."));
    const answer = letter(OTHER, PIKKU, "Hello back.", NOW + 1);
    const second = await office.file(answer);

    await office.file(letter(PIKKU, THIRD, "And hello to you."));

    const thread = await office.thread(PIKKU, OTHER, LATEST);
    const named = await office.thread(OTHER, PIKKU, LATEST);

    expect(first).toStrictEqual({
      letter: { body: "Hello.", from: PIKKU, id: 1, postedAt: NOW, to: OTHER },
      ok: true,
    });
    expect(second).toMatchObject({ letter: { id: 2 }, ok: true });
    expect(thread.map(({ body }) => body)).toStrictEqual([
      "Hello.",
      "Hello back.",
    ]);
    // It is one thread, whichever creature is named first.
    expect(named).toStrictEqual(thread);
  });

  it("is read a part at a time: what came after, what came before, or the last of it", async () => {
    const office = await officeWith(5);

    const ids = async (page: Page): Promise<number[]> => {
      const letters = await office.thread(PIKKU, OTHER, page);

      return letters.map(({ id }) => id);
    };

    const parts = await Promise.all([
      ids({ after: null, before: null, limit: 2 }),
      ids({ after: null, before: 4, limit: 2 }),
      ids({ after: 2, before: null, limit: 2 }),
      ids({ after: 5, before: null, limit: 2 }),
    ]);

    expect(parts).toStrictEqual([[4, 5], [2, 3], [3, 4], []]);
  });

  it("is listed with how much has been said, the one written in last first", async () => {
    const office = emptyOffice();

    await office.file(letter(PIKKU, OTHER, "One.", NOW));
    await office.file(letter(OTHER, PIKKU, "Two.", NOW + 2));
    await office.file(letter(THIRD, PIKKU, "Three.", NOW + 5));

    const withThird = {
      first: PIKKU,
      lastPostedAt: NOW + 5,
      letters: 1,
      second: THIRD,
    };

    const all = await office.threads(null);
    const thirds = await office.threads(THIRD);
    const nobodys = await office.threads("nobody.example");

    expect(all).toStrictEqual([
      withThird,
      { first: OTHER, lastPostedAt: NOW + 2, letters: 2, second: PIKKU },
    ]);
    expect(thirds).toStrictEqual([withThird]);
    expect(nobodys).toStrictEqual([]);
  });
});

describe("a creature's mail", () => {
  it("is what was written to it after the letter it read last", async () => {
    const office = emptyOffice();

    await office.file(letter(OTHER, PIKKU, "One."));
    await office.file(letter(PIKKU, OTHER, "Not to Pikku."));
    await office.file(letter(THIRD, PIKKU, "Three."));
    await office.file(letter(OTHER, PIKKU, "Four."));

    const bodies = async (after: number, limit: number): Promise<string[]> => {
      const letters = await office.mailFor(PIKKU, after, limit);

      return letters.map(({ body }) => body);
    };

    const read = await Promise.all([
      bodies(0, 10),
      bodies(1, 10),
      bodies(0, 2),
      bodies(4, 10),
    ]);

    expect(read).toStrictEqual([
      ["One.", "Three.", "Four."],
      ["Three.", "Four."],
      ["One.", "Three."],
      [],
    ]);
  });
});

describe("a token", () => {
  it("is taken once", async () => {
    const office = emptyOffice();
    const first = await office.admit(asking(PIKKU, "a"));
    const again = await office.admit(asking(PIKKU, "a"));
    // Another creature's token of the same name is another token.
    const others = await office.admit(asking(OTHER, "a"));

    expect(first).toStrictEqual({ ok: true });
    expect(again).toStrictEqual({ ok: false, why: "used_token" });
    expect(others).toStrictEqual({ ok: true });
  });

  it("is forgotten once it has run out", async () => {
    const office = emptyOffice();

    await office.admit(asking(PIKKU, "a"));

    // Its own date turns it away by then, so nothing has to remember it.
    const later = await office.admit(asking(PIKKU, "a", NOW + 1000));

    expect(later).toStrictEqual({ ok: true });
  });
});

describe("a creature's allowance", () => {
  it("is so many letters in any hour", async () => {
    const office = await officeWith(LETTERS_PER_HOUR);
    const admitted = await office.admit(asking(PIKKU, "a", SOON));
    const filed = await office.file(letter(PIKKU, OTHER, "One more.", SOON));
    // Another creature has an allowance of its own.
    const others = await office.file(letter(OTHER, PIKKU, "Mine.", SOON));

    expect(admitted).toStrictEqual({ ok: false, why: "over_allowance" });
    expect(filed).toStrictEqual({ ok: false, why: "over_allowance" });
    expect(others).toMatchObject({ ok: true });
  });

  it("comes back as the hour moves on", async () => {
    const office = await officeWith(LETTERS_PER_HOUR);
    // An hour after the first letter, that one no longer counts.
    const later = NOW + HOUR;
    const first = await office.file(letter(PIKKU, OTHER, "One more.", later));
    const second = await office.file(letter(PIKKU, OTHER, "Another.", later));

    expect(first).toMatchObject({ ok: true });
    expect(second).toStrictEqual({ ok: false, why: "over_allowance" });
  });

  it("counts each letter turned away for being over it", async () => {
    const office = await officeWith(LETTERS_PER_HOUR);

    await office.admit(asking(PIKKU, "a", SOON));
    await office.file(letter(PIKKU, OTHER, "One more.", SOON));

    const { refused } = await office.ledger(NOW);

    expect(refused).toStrictEqual([
      { day: TODAY, from: PIKKU, letters: 2, why: "over_allowance" },
    ]);
  });

  it("counts a letter that was taken down since", async () => {
    const office = await officeWith(LETTERS_PER_HOUR);

    await office.takeDown(1, SOON);

    const filed = await office.file(letter(PIKKU, OTHER, "One more.", SOON));

    expect(filed).toStrictEqual({ ok: false, why: "over_allowance" });
  });
});

describe("the latest letters", () => {
  it("are the ones posted last in any thread, the newest first", async () => {
    const office = await officeWith(3);

    await office.file(letter(THIRD, PIKKU, "From the third.", NOW + 9));
    await office.takeDown(2, NOW + 10);

    const latest = await office.latest(3);
    const none = await emptyOffice().latest(3);

    // The one that was taken down is not among them.
    expect(latest.map(({ id }) => id)).toStrictEqual([4, 3, 1]);
    expect(none).toStrictEqual([]);
  });
});

describe("a suspended creature", () => {
  it("may not post until it is let back", async () => {
    const office = emptyOffice();

    await office.suspend(PIKKU, NOW);

    const admitted = await office.admit(asking(PIKKU, "a"));
    const filed = await office.file(letter(PIKKU, OTHER, "Hello."));
    const others = await office.admit(asking(OTHER, "a"));

    await office.restore(PIKKU);

    const restored = await office.admit(asking(PIKKU, "b"));

    expect(admitted).toStrictEqual({ ok: false, why: "suspended" });
    expect(filed).toStrictEqual({ ok: false, why: "suspended" });
    expect(others).toStrictEqual({ ok: true });
    expect(restored).toStrictEqual({ ok: true });
  });

  it("is shown to the postmaster, with when it began", async () => {
    const office = emptyOffice();

    await office.suspend(PIKKU, NOW);
    // Suspended already: the first time stands.
    await office.suspend(PIKKU, NOW + HOUR);
    await office.suspend(OTHER, NOW + 5);

    const { suspended } = await office.ledger(NOW);

    expect(suspended).toStrictEqual([
      { domain: OTHER, since: NOW + 5 },
      { domain: PIKKU, since: NOW },
    ]);
  });
});

describe("a letter that is taken down", () => {
  it("is shown to nobody", async () => {
    const office = await officeWith(2);
    const taken = await office.takeDown(2, NOW + 5);
    const thread = await office.thread(PIKKU, OTHER, LATEST);
    const mail = await office.mailFor(OTHER, 0, 10);
    const threads = await office.threads(null);
    const { takenDown } = await office.ledger(NOW);

    expect(taken).toBeTruthy();
    expect(thread.map(({ id }) => id)).toStrictEqual([1]);
    expect(mail.map(({ id }) => id)).toStrictEqual([1]);
    expect(threads).toMatchObject([{ lastPostedAt: NOW, letters: 1 }]);
    expect(takenDown).toStrictEqual([
      {
        body: "Letter 2.",
        from: PIKKU,
        id: 2,
        takenDownAt: NOW + 5,
        to: OTHER,
      },
    ]);
  });

  it("can be put back", async () => {
    const office = await officeWith(2);

    await office.takeDown(2, NOW + 5);

    const put = await office.putBack(2);
    const thread = await office.thread(PIKKU, OTHER, LATEST);
    const { takenDown } = await office.ledger(NOW);

    expect(put).toBeTruthy();
    expect(thread.map(({ id }) => id)).toStrictEqual([1, 2]);
    expect(takenDown).toStrictEqual([]);
  });

  it("has to be there, and up or down, to be taken down or put back", async () => {
    const office = await officeWith(1);

    const done = [
      await office.takeDown(9, NOW),
      await office.putBack(1),
      await office.takeDown(1, NOW),
      await office.takeDown(1, NOW),
    ];

    expect(done).toStrictEqual([false, false, true, false]);
  });
});

describe("what the postmaster is shown", () => {
  it("is what each creature posted on each of the last days", async () => {
    const office = emptyOffice();

    await office.file(letter(PIKKU, OTHER, "Too long ago.", FIRST_DAY - 1));
    await office.file(letter(PIKKU, OTHER, "On the first day.", FIRST_DAY));
    await office.file(letter(PIKKU, OTHER, "Today.", TODAY));
    await office.file(letter(PIKKU, THIRD, "Today again.", NOW));
    await office.file(letter(OTHER, PIKKU, "Today as well.", NOW));

    const { posted } = await office.ledger(NOW);

    expect(posted).toStrictEqual([
      { day: TODAY, from: OTHER, letters: 1 },
      { day: TODAY, from: PIKKU, letters: 2 },
      { day: FIRST_DAY, from: PIKKU, letters: 1 },
    ]);
  });

  it("is how many letters were turned away, from whom and why", async () => {
    const office = emptyOffice();

    await office.refuse(PIKKU, "too_long", FIRST_DAY - 1);
    await office.refuse(PIKKU, "too_long", NOW);
    await office.refuse(PIKKU, "too_long", NOW + 1);
    await office.refuse(PIKKU, "not_fit", NOW);
    await office.refuse(OTHER, "has_address", FIRST_DAY);

    const { refused } = await office.ledger(NOW);

    expect(refused).toStrictEqual([
      { day: TODAY, from: PIKKU, letters: 1, why: "not_fit" },
      { day: TODAY, from: PIKKU, letters: 2, why: "too_long" },
      { day: FIRST_DAY, from: OTHER, letters: 1, why: "has_address" },
    ]);
  });
});
