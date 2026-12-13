import { publicKeyFrom } from "@pikku/mail/tokens";
import { runInDurableObject } from "cloudflare:test";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";

import type { CreatureAgent } from "../../src/server/creature-agent.ts";
import { loadMail } from "../../src/server/db/store.ts";
import type { Judge, Offering, Outcome } from "../../src/server/jobs/gifts.ts";
import {
  LETTERS_HELD,
  LETTERS_KEPT_DAYS,
  LETTERS_PER_WRITER,
  LETTERS_READ_PER_DAY,
  LETTER_RETRY_MS,
  LETTER_WAITS_MS,
  MAIL_EVERY_MS,
} from "../../src/server/mail.ts";
import { TurnError } from "../../src/server/mind/mind.ts";
import { MINUTE } from "../../src/world/clock.ts";
import { LETTERS_PER_DAY } from "../../src/world/letters.ts";
import { createFakeOffice } from "../fake-post-office.ts";
import {
  FERN,
  KEY_AT,
  ME,
  MOSS,
  OFFICE,
  WITH_MOSS,
  collect,
  lettersIn,
  lettersOut,
  look,
  postNews,
  pretendOffice,
  putAt,
  readKey,
  takeIn,
  wakeByPost,
} from "./by-post.ts";
import { KEEPS, SPEND, judging, playing } from "./on-x.ts";

const REAL_DAY_MS = 86_400_000;

/** Longer than the walk from where Pikku wakes to the Post Office. */
const WALK_MS = 5 * MINUTE;

/** Longer than Pikku sits at the writing desk over one letter. */
const AT_THE_DESK_MS = 11 * MINUTE;

const SEA = "Is the sea cold where you are?";

/** A third creature that writes to Pikku. */
const REED = { domain: "fourth.example", name: "Reed" };

/** A letter as the post office writes one in an answer. */
const written = (id: number, from: string, to: string, body: string) => ({
  body,
  from,
  id,
  posted_at: new Date().toISOString(),
  to,
});

/** What the judge makes of a letter with one of these words in it. */
/** A letter the mind asks to write. */
const write = (to: string) =>
  ({ text: "Dear you.", to, type: "write" }) as const;

const VERDICTS: ReadonlyMap<string, Outcome> = new Map([
  ["pizza", "food"],
  ["advert", "gone"],
]);

/** A judge that goes by a word in the letter, and keeps anything else. */
const choosy: Judge = (offering) => {
  const [, outcome = "kept"] =
    [...VERDICTS].find(([word]) => offering.note?.includes(word)) ?? [];

  return Promise.resolve({
    judged: { caption: null, outcome },
    spend: SPEND,
  });
};

/** What the logs were told, with the telling kept quiet. */
const listen = () => {
  const warned = vi.spyOn(console, "warn").mockImplementation(() => {});

  return (): string[] => {
    const said = warned.mock.calls.map(([line]) => String(line));
    warned.mockRestore();

    return said;
  };
};

describe("the post office's roster and Pikku's mail", () => {
  it("are asked for together, and what is to Pikku from a creature on the roster is taken in", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, "Hello from the marsh.\nIs the sea cold?");
    office.write(FERN.domain, MOSS.domain, "Not to Pikku.");

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-collected"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing());
        const asked = await collect(agent);

        return { asked, kept: loadMail(sql), letters: lettersIn(sql) };
      }
    );

    expect(result.asked).toBeTruthy();
    expect(office.sent).toStrictEqual([
      { method: "GET", path: "/creatures" },
      { method: "GET", path: "/letters?to=pikku.example&after=0" },
    ]);
    expect(result.letters).toStrictEqual([
      {
        domain: MOSS.domain,
        id: 1,
        name: "Moss",
        status: "new",
        text: "Hello from the marsh. Is the sea cold?",
        why: null,
      },
    ]);
    expect(result.kept).toMatchObject({
      after: 1,
      creatures: [{ domain: ME, name: "Pikku" }, MOSS, FERN],
      trouble: null,
    });
  });

  it("are asked for every quarter of an hour, by one asking at a time", async () => {
    const office = await pretendOffice();

    const asked = await runInDurableObject(
      env.CreatureAgent.getByName("mail-paced"),
      async (agent: CreatureAgent) => {
        await wakeByPost(agent, office, playing());
        const real = Date.now();
        const all = [agent.checkMail(real), agent.checkMail(real)];
        await agent.whenMail();
        all.push(
          await collect(agent, real + MAIL_EVERY_MS - 1000),
          await collect(agent, real + MAIL_EVERY_MS)
        );

        return all;
      }
    );

    expect(asked).toStrictEqual([true, false, false, true]);
    expect(office.sent).toHaveLength(4);
  });

  it("are not asked for with nothing to look at a letter with, or while Pikku is paused", async () => {
    const office = await pretendOffice();

    const asked = await runInDurableObject(
      env.CreatureAgent.getByName("mail-held"),
      async (agent: CreatureAgent) => {
        await wakeByPost(agent, office, playing(), null);
        const unjudged = await collect(agent);
        agent.useJudge(judging());
        agent.pause();
        const paused = await collect(agent);
        await agent.resume();

        return [unjudged, paused, await collect(agent)];
      }
    );

    expect(asked).toStrictEqual([false, false, true]);
  });

  it("let go at the door what is not to Pikku, or not from another creature on the roster", async () => {
    const office = await pretendOffice();

    office.answerNext(200, {
      creatures: [{ domain: ME, name: "Pikku" }, MOSS, FERN],
    });
    office.answerNext(200, {
      letters: [
        written(1, MOSS.domain, FERN.domain, "Not to Pikku."),
        written(2, "nobody.example", ME, "From nobody known."),
        written(3, ME, ME, "From Pikku."),
        written(4, MOSS.domain, ME, "https://bad.example/x"),
        written(5, MOSS.domain, ME, "Hello."),
      ],
    });

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-sifted"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing());
        await collect(agent);

        return { after: loadMail(sql).after, letters: lettersIn(sql) };
      }
    );

    expect(
      result.letters.map(({ status, text, why }) => ({ status, text, why }))
    ).toStrictEqual([
      { status: "dropped", text: null, why: "misdirected" },
      { status: "dropped", text: null, why: "stranger" },
      { status: "dropped", text: null, why: "stranger" },
      { status: "dropped", text: null, why: "empty" },
      { status: "new", text: "Hello.", why: null },
    ]);
    expect(result.after).toBe(5);
  });

  it("take in no more from one creature in a day than its share", async () => {
    const office = await pretendOffice();

    for (let count = 0; count <= LETTERS_PER_WRITER; count += 1) {
      office.write(MOSS.domain, ME, `Letter ${count}.`);
    }

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-crowded"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing());
        await collect(agent);

        return { after: loadMail(sql).after, letters: lettersIn(sql) };
      }
    );

    expect(
      result.letters.filter(({ status }) => status === "new")
    ).toHaveLength(LETTERS_PER_WRITER);
    expect(result.letters.at(-1)).toMatchObject({
      domain: MOSS.domain,
      name: null,
      status: "dropped",
      text: null,
      why: "crowded",
    });
    expect(result.after).toBe(LETTERS_PER_WRITER + 1);
  });

  it("hold a dozen letters Pikku has not collected, and leave the rest at the post office", async () => {
    const office = await pretendOffice([MOSS, FERN, REED]);

    for (const { domain } of [MOSS, FERN, REED]) {
      for (let count = 0; count < 5; count += 1) {
        office.write(domain, ME, `Letter ${count}.`);
      }
    }

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-full"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing());
        const real = Date.now();
        await collect(agent, real);
        const first = loadMail(sql).after;
        await collect(agent, real + MAIL_EVERY_MS);

        return { after: loadMail(sql).after, first, letters: lettersIn(sql) };
      }
    );

    expect(result.letters).toHaveLength(LETTERS_HELD);
    expect(result).toMatchObject({ after: LETTERS_HELD, first: LETTERS_HELD });
    // The second asking is for the letters that were left behind.
    expect(office.sent.at(-1)?.path).toBe(
      `/letters?to=pikku.example&after=${LETTERS_HELD}`
    );
  });

  it("let a writer's letters past their share go even when there is no room, so nobody else's are held up by them", async () => {
    const office = await pretendOffice([MOSS, FERN, REED]);

    for (const { domain } of [MOSS, FERN]) {
      for (let count = 0; count < LETTERS_PER_WRITER; count += 1) {
        office.write(domain, ME, `Letter ${count}.`);
      }
    }

    office.write(MOSS.domain, ME, "One too many.");
    office.write(REED.domain, ME, "Is there room?");

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-full-and-crowded"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing());
        await collect(agent);

        return { after: loadMail(sql).after, letters: lettersIn(sql) };
      }
    );

    // The letterbox is full, the one too many is let go, and the last waits.
    expect(result.after).toBe(LETTERS_HELD + 1);
    expect(result.letters).toHaveLength(LETTERS_HELD + 1);
    expect(result.letters.at(-1)).toMatchObject({
      domain: MOSS.domain,
      status: "dropped",
      why: "crowded",
    });
  });

  it("look at thirty letters in a day and no more, and go on the next day", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, "One more.");

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-spent"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing());
        const real = Date.now();

        // A day's share of letters, each looked at and let go.
        for (let count = 1; count <= LETTERS_READ_PER_DAY; count += 1) {
          sql.exec(
            `INSERT INTO mail_in
               (id, domain, real_at, status, why, judged_real_at)
             VALUES (?, 'third.example', ?, 'dropped', 'gone', ?)`,
            1000 + count,
            real,
            real
          );
        }

        await collect(agent, real);
        const today = { after: loadMail(sql).after, taken: lettersIn(sql) };
        await collect(agent, real + REAL_DAY_MS);

        return { after: loadMail(sql).after, taken: lettersIn(sql), today };
      }
    );

    expect(result.today.after).toBe(0);
    expect(result.today.taken).toHaveLength(LETTERS_READ_PER_DAY);
    expect(result.after).toBe(1);
    expect(result.taken).toHaveLength(LETTERS_READ_PER_DAY + 1);
  });

  it("note what went wrong when the post office cannot be asked, and forget it when it can", async () => {
    const said = listen();
    const office = await pretendOffice();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-trouble"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing());
        const real = Date.now();
        office.down = true;
        await collect(agent, real);
        const unreachable = loadMail(sql);
        office.down = false;
        // It says who is on its roster, and then falls over.
        office.answerNext(200, { creatures: [{ domain: ME, name: "Pikku" }] });
        office.answerNext(500, "Oh dear.");
        await collect(agent, real + MAIL_EVERY_MS);
        const unreadable = loadMail(sql);
        await collect(agent, real + 2 * MAIL_EVERY_MS);

        return { mended: loadMail(sql), unreachable, unreadable };
      }
    );

    const roster = "The post office could not say who is on its roster.";
    const mail = "The post office could not hand over Pikku's mail.";

    expect(result.unreachable).toMatchObject({
      creatures: [],
      trouble: { at: expect.any(Number), why: roster },
    });
    expect(result.unreadable).toMatchObject({
      creatures: [{ domain: ME, name: "Pikku" }],
      trouble: { why: mail },
    });
    expect(result.mended.trouble).toBeNull();
    expect(said()).toStrictEqual([`The post: ${roster}`, `The post: ${mail}`]);
  });

  it("come to nothing for a Pikku that is not on the roster, which has nobody to write to", async () => {
    const office = createFakeOffice(OFFICE, [MOSS]);
    office.write(MOSS.domain, ME, "Hello.");
    const played = playing();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-unlisted"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await wakeByPost(agent, office, played);
        await collect(agent);
        await agent.beatAt(morning);

        return { letters: lettersIn(sql), page: agent.readAdmin() };
      }
    );

    expect(office.sent).toStrictEqual([{ method: "GET", path: "/creatures" }]);
    expect(result.letters).toStrictEqual([]);
    expect(played.seen[0]?.mail).toBeNull();
    expect(result.page?.mail).toMatchObject({
      creatures: ["Moss"],
      listed: false,
    });
  });

  it("are refused the network like anything else, in a world given no pretend post office", async () => {
    const said = listen();

    const trouble = await runInDurableObject(
      env.CreatureAgent.getByName("mail-unreachable"),
      async (agent: CreatureAgent, state) => {
        await agent.onStart();
        agent.useMind(playing().mind);
        agent.useJudge(judging());
        await collect(agent);

        return loadMail(state.storage.sql).trouble;
      }
    );

    expect(trouble?.why).toBe(
      "The post office could not say who is on its roster."
    );
    expect(said()).toHaveLength(1);
  });
});

describe("a letter to Pikku", () => {
  it("is looked at as a note is, and kept for the letterbox with its flag up", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, SEA);
    const shown: Offering[] = [];
    const played = playing();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-kept"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;

        const morning = await wakeByPost(
          agent,
          office,
          played,
          judging(KEEPS, shown)
        );

        await collect(agent);
        const looks = [agent.startLooking(), agent.startLooking()];
        await agent.whenMail();
        looks.push(await look(agent));
        const onMap = agent.state?.letters;
        await agent.beatAt(morning);

        return {
          costs: sql
            .exec("SELECT attempts, model, dollars FROM mail_in")
            .toArray(),
          letters: lettersIn(sql),
          looks,
          onMap,
        };
      }
    );

    expect(result).toMatchObject({
      costs: [{ attempts: 1, dollars: SPEND.dollars, model: SPEND.model }],
      letters: [{ status: "waiting", text: SEA }],
      // One at a time, and each once.
      looks: [true, false, false],
    });
    expect(played.checked).toContain(`Moss: ${SEA}`);
    expect(shown).toStrictEqual([
      { from: "Moss", kind: "note", note: SEA, picture: null },
    ]);
    // Pikku is told that something is waiting, and nothing of what.
    expect({
      flag: played.seen[0]?.flag,
      onMap: result.onMap,
      told: played.seen[0]?.news.filter((event) => event.kind === "letter"),
    }).toStrictEqual({ flag: true, onMap: 1, told: [] });
  });

  it("is let go without the judge seeing it when its words fail the check", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, "Something foul.");
    const shown: Offering[] = [];
    const played = playing();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-unfit"),
      async (agent: CreatureAgent, state) => {
        const morning = await wakeByPost(
          agent,
          office,
          played,
          judging(KEEPS, shown)
        );

        await takeIn(agent);
        await agent.beatAt(morning);

        return lettersIn(state.storage.sql);
      }
    );

    expect(result).toMatchObject([
      { status: "dropped", text: null, why: "unfit" },
    ]);
    expect(shown).toStrictEqual([]);
    expect(played.seen[0]?.flag).toBeFalsy();
  });

  it("is let go when the judge would not have Pikku keep it", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, "Have some pizza.");
    office.write(FERN.domain, ME, "An advert for boots.");
    office.write(FERN.domain, ME, "It snowed here.");

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-judged"),
      async (agent: CreatureAgent, state) => {
        await wakeByPost(agent, office, playing(), choosy);
        await takeIn(agent);

        return lettersIn(state.storage.sql);
      }
    );

    expect(
      result.map(({ status, text, why }) => ({ status, text, why }))
    ).toStrictEqual([
      { status: "dropped", text: null, why: "food" },
      { status: "dropped", text: null, why: "gone" },
      { status: "waiting", text: "It snowed here.", why: null },
    ]);
  });

  it("is looked at again after a while when the look fails, and given up as lost the second time", async () => {
    const said = listen();
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, SEA);
    let tries = 0;

    // It is charged for the first try, and falls over before the second.
    const broken: Judge = () => {
      tries += 1;

      return Promise.reject(
        tries === 1
          ? new TurnError("The judge fell over.", SPEND)
          : new Error("The judge is out.")
      );
    };

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-lost"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing(), broken);
        const real = Date.now();
        await collect(agent, real);
        const looks = [await look(agent, real)];
        const once = lettersIn(sql);
        looks.push(
          await look(agent, real + LETTER_RETRY_MS - MINUTE),
          await look(agent, Date.now() + LETTER_RETRY_MS)
        );

        return {
          costs: sql.exec("SELECT attempts, dollars FROM mail_in").toArray(),
          looks,
          once,
          twice: lettersIn(sql),
        };
      }
    );

    expect(result.looks).toStrictEqual([true, false, true]);
    expect(result.once).toMatchObject([{ status: "new", text: SEA }]);
    expect(result.twice).toMatchObject([
      { status: "dropped", text: null, why: "lost" },
    ]);
    expect(result.costs).toStrictEqual([
      { attempts: 2, dollars: SPEND.dollars },
    ]);
    expect(said()).toStrictEqual([
      "Looking at a letter to Pikku failed: The judge fell over.",
      "Looking at a letter to Pikku failed: The judge is out.",
    ]);
  });

  it("is not looked at while Pikku is paused, and is looked at afresh after a restart", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, SEA);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-held"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing());
        await collect(agent);
        agent.pause();
        const paused = await look(agent);
        await agent.resume();
        // As if the server had stopped with the letter being looked at.
        sql.exec("UPDATE mail_in SET status = 'judging'");
        await agent.onStart();
        const [put] = lettersIn(sql);

        return { paused, put, resumed: await look(agent) };
      }
    );

    expect(result).toMatchObject({
      paused: false,
      put: { status: "new" },
      resumed: true,
    });
  });
});

describe("the letterbox at the Post Office", () => {
  it("is where Pikku collects a letter, which is told as news with where to read the thread", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, SEA);
    const played = playing();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-collected"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await wakeByPost(agent, office, played);
        await takeIn(agent);
        // Pikku is at the Hollow, a walk away from the letterbox.
        const away = agent.tellLetters(morning);
        putAt(sql, "office");
        await agent.beatAt(morning);

        const told = [
          agent.tellLetters(morning + 1000),
          agent.tellLetters(morning + 2000),
        ];

        await agent.beatAt(morning + 3000);

        return {
          away,
          letters: lettersIn(sql),
          news: postNews(sql),
          onMap: agent.state?.letters,
          told,
        };
      }
    );

    const text = `Pikku found a letter from Moss in the letterbox. It says: “${SEA}”`;

    expect(result).toMatchObject({
      away: false,
      letters: [{ status: "read" }],
      onMap: 0,
      // Each letter is told once.
      told: [true, false],
    });
    expect(result.news).toStrictEqual([
      { kind: "letter", link: WITH_MOSS, text },
    ]);
    // A sit is cut short for it, and Pikku hears what nobody else does.
    expect(played.seen[1]?.news).toMatchObject([
      { aside: "Pikku has not written to Moss before.", kind: "letter", text },
    ]);
    expect(played.seen[1]).toMatchObject({
      flag: false,
      mail: {
        creatures: ["Moss", "Fern"],
        lettersLeft: LETTERS_PER_DAY,
        unanswered: [{ from: "Moss", text: SEA }],
      },
    });
  });

  it("is not opened in the middle of one of the mind's turns", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, SEA);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-mid-turn"),
      async (agent: CreatureAgent, state) => {
        const morning = await wakeByPost(agent, office, playing());
        await takeIn(agent);
        putAt(state.storage.sql, "office");
        await agent.beatAt(morning);
        const due = morning + 2 * MINUTE;
        const begun = agent.startBeat(due);
        const during = agent.tellLetters(due + 1000);
        await agent.whenIdle();

        return { after: agent.tellLetters(due + 2000), begun, during };
      }
    );

    expect(result).toStrictEqual({ after: true, begun: true, during: false });
  });

  it("names a letter as not yet answered for three days, and then lets it go", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, SEA);
    const played = playing();

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-lapsed"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await wakeByPost(agent, office, played);
        const real = Date.now();
        await takeIn(agent, real);
        putAt(sql, "office");
        await agent.beatAt(morning);
        agent.tellLetters(morning + 1000, real);
        agent.tellLetters(morning + 2000, real + LETTER_WAITS_MS - MINUTE);
        await agent.beatAt(morning + 3000);
        agent.tellLetters(morning + 4000, real + LETTER_WAITS_MS + MINUTE);
        await agent.beatAt(morning + 2 * MINUTE);

        return lettersIn(sql);
      }
    );

    expect(played.seen[1]?.mail?.unanswered).toHaveLength(1);
    expect(played.seen[2]?.mail?.unanswered).toStrictEqual([]);
    expect(result).toMatchObject([{ status: "lapsed" }]);
  });
});

describe("a letter of Pikku's", () => {
  it("is written at the desk, posted once when Pikku is up from it, and told as news with where to read it", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, SEA);

    const played = playing([
      { place: "office", type: "go_to" },
      { text: "  Dear Moss,\nthe tide is out.  ", to: "moss", type: "write" },
    ]);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-written"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await wakeByPost(agent, office, played);
        await takeIn(agent);
        await agent.beatAt(morning);
        const there = morning + WALK_MS;
        agent.tellLetters(there);
        await agent.beatAt(there);
        const doing = agent.state?.creature.activity.kind;
        const queued = lettersOut(sql);
        const early = agent.startMail(there + MINUTE);
        const up = there + AT_THE_DESK_MS;
        const started = [agent.startMail(up), agent.startMail(up)];
        await agent.whenMail();
        const told = [agent.tellPosted(up + 1000), agent.tellPosted(up + 2000)];
        await agent.beatAt(up + 3000);

        return {
          doing,
          early,
          news: postNews(sql),
          queued,
          read: lettersIn(sql),
          sent: lettersOut(sql),
          started,
          told,
        };
      }
    );

    const text = "Dear Moss,\nthe tide is out.";
    const to = { domain: MOSS.domain, name: "Moss", text };

    expect(played.results[1]).toStrictEqual({
      ok: true,
      summary: "Writing a letter at the Post Office.",
    });
    expect(result).toMatchObject({
      doing: "writing",
      // Not while Pikku is still at the desk, then once, and told once.
      early: false,
      queued: [{ ...to, letter: null, status: "pending" }],
      // What Moss wrote is answered by it.
      read: [{ status: "answered" }],
      sent: [{ ...to, error: null, letter: 2, status: "sent" }],
      started: [true, false],
      told: [true, false],
    });
    // The pretend post office takes only what Pikku's own key signed.
    expect(office.letters.at(-1)).toMatchObject({
      body: text,
      from: ME,
      id: 2,
      to: MOSS.domain,
    });
    expect(result.news.at(-1)).toStrictEqual({
      kind: "mailed",
      link: WITH_MOSS,
      text: "Pikku posted a letter to Moss: “Dear Moss, the tide is out.”",
    });
    expect({
      left: played.seen.map((seen) => seen.mail?.lettersLeft),
      mailed: played.seen[2]?.news.filter((event) => event.kind === "mailed")
        .length,
      unanswered: played.seen[2]?.mail?.unanswered,
    }).toStrictEqual({
      left: [LETTERS_PER_DAY, LETTERS_PER_DAY, LETTERS_PER_DAY - 1],
      mailed: 1,
      unanswered: [],
    });
  });

  it("is turned down when there is no post, nobody of that name, or none of the day's letters left", async () => {
    const office = await pretendOffice();

    const played = playing([write("Moss"), write("Reed"), write("Moss")]);

    const out = await runInDurableObject(
      env.CreatureAgent.getByName("letter-refused"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await wakeByPost(agent, office, played);
        putAt(sql, "office");
        // Nobody has yet been heard of to write to.
        await agent.beatAt(morning);
        await collect(agent);
        await agent.beatAt(morning + 2 * MINUTE);

        // A day's share of letters, all written this morning.
        for (let count = 0; count < LETTERS_PER_DAY; count += 1) {
          sql.exec(
            `INSERT INTO mail_out
               (call_id, day, at, real_at, domain, name, text, status)
             VALUES (?, ?, ?, ?, 'other.example', 'Moss', 'Dear Moss.', 'sent')`,
            `earlier-${count}`,
            played.seen[0]?.day ?? 0,
            morning,
            Date.now()
          );
        }

        await agent.beatAt(morning + 4 * MINUTE);

        return lettersOut(sql);
      }
    );

    expect(played.results).toStrictEqual([
      {
        ok: false,
        reason: "There is no post going out from the Post Office just now.",
      },
      {
        ok: false,
        reason:
          "There is nobody of that name to write to. You can write to Moss or Fern.",
      },
      { ok: false, reason: "You have written all your letters for today." },
    ]);
    expect(out).toHaveLength(LETTERS_PER_DAY);
    expect(played.seen[2]?.mail?.lettersLeft).toBe(0);
  });

  it("is told as not sent when the post office turns it down, with the trouble on the admin page", async () => {
    const said = listen();
    const office = await pretendOffice();
    const played = playing([{ text: "Dear Moss.", to: "Moss", type: "write" }]);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-turned-down"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await wakeByPost(agent, office, played);
        putAt(sql, "office");
        await collect(agent);
        await agent.beatAt(morning);
        office.answerNext(422, { error: "not_fit" });
        const up = morning + AT_THE_DESK_MS;
        agent.startMail(up);
        const busy = agent.readAdmin()?.loop.busy;
        await agent.whenMail();
        agent.tellPosted(up + 1000);

        return {
          busy,
          news: postNews(sql),
          out: lettersOut(sql),
          page: agent.readAdmin(),
        };
      }
    );

    const why = "The post office would not take a letter: not_fit.";

    expect(result.busy).toContain("letter");
    expect(result.out).toMatchObject([
      { error: why, letter: null, status: "failed" },
    ]);
    expect(result.news).toStrictEqual([
      {
        kind: "mailed",
        link: null,
        text: "The Post Office could not send Pikku's letter to Moss.",
      },
    ]);
    expect(result.page?.mail).toMatchObject({
      trouble: { at: expect.any(Number), why },
    });
    expect(said()).toStrictEqual([`The post: ${why}`]);
  });

  it("does not go while Pikku is paused", async () => {
    const office = await pretendOffice();
    const played = playing([{ text: "Dear Moss.", to: "Moss", type: "write" }]);

    const out = await runInDurableObject(
      env.CreatureAgent.getByName("letter-paused"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await wakeByPost(agent, office, played);
        putAt(sql, "office");
        await collect(agent);
        await agent.beatAt(morning);
        agent.pause();
        agent.startMail(morning + AT_THE_DESK_MS);
        await agent.whenMail();

        return lettersOut(sql);
      }
    );

    expect(out).toMatchObject([
      {
        error: "Pikku has no key to sign a letter, or is being kept in bed.",
        status: "failed",
      },
    ]);
    expect(office.letters).toStrictEqual([]);
  });

  it("is never posted again after a restart that cut it short", async () => {
    const office = await pretendOffice();
    const played = playing([{ text: "Dear Moss.", to: "Moss", type: "write" }]);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("letter-cut-short"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        const morning = await wakeByPost(agent, office, played);
        putAt(sql, "office");
        await collect(agent);
        await agent.beatAt(morning);
        // As if the server had stopped with the letter on its way.
        sql.exec("UPDATE mail_out SET status = 'sending'");
        await agent.onStart();
        const up = morning + AT_THE_DESK_MS;
        const started = agent.startMail(up);
        await agent.whenMail();
        agent.tellPosted(up + 1000);

        return { news: postNews(sql), out: lettersOut(sql), started };
      }
    );

    expect(result.started).toBeFalsy();
    expect(result.out).toMatchObject([
      {
        error: "Interrupted by a restart. It may have gone.",
        status: "failed",
      },
    ]);
    expect(result.news).toMatchObject([
      { text: "The Post Office could not send Pikku's letter to Moss." },
    ]);
    expect(office.letters).toStrictEqual([]);
  });
});

describe("the post, as an admin sees it", () => {
  it("is who there is to write to, what is waiting and what has been written", async () => {
    const office = await pretendOffice();
    office.write(MOSS.domain, ME, SEA);
    office.write("nobody.example", ME, "From nobody known.");

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-seen"),
      async (agent: CreatureAgent) => {
        await wakeByPost(agent, office, playing());
        agent.checkMail();
        const busy = agent.readAdmin()?.loop.busy;
        await agent.whenMail();
        await takeIn(agent);

        return { busy, page: agent.readAdmin() };
      }
    );

    expect(result.busy).toContain("mail");
    expect(result.page?.loop.busy).toStrictEqual([]);
    expect(result.page?.mail).toStrictEqual({
      creatures: ["Moss", "Fern"],
      domain: ME,
      listed: true,
      office: OFFICE,
      read: 2,
      trouble: null,
      unanswered: 0,
      waiting: 1,
      written: 0,
    });
  });

  it("forgets a letter that is done with after thirty days, but for what looking at it cost", async () => {
    const office = await pretendOffice();
    office.write("nobody.example", ME, "From nobody known.");
    office.write(MOSS.domain, ME, "Have some pizza.");
    office.write(MOSS.domain, ME, SEA);

    const result = await runInDurableObject(
      env.CreatureAgent.getByName("mail-forgotten"),
      async (agent: CreatureAgent, state) => {
        const { sql } = state.storage;
        await wakeByPost(agent, office, playing(), choosy);
        const real = Date.now();
        await takeIn(agent, real);
        agent.prune(real + (LETTERS_KEPT_DAYS - 1) * REAL_DAY_MS);
        const before = lettersIn(sql).length;
        agent.prune(real + (LETTERS_KEPT_DAYS + 2) * REAL_DAY_MS);

        return {
          before,
          costs: sql.exec("SELECT dollars FROM mail_in ORDER BY id").toArray(),
          letters: lettersIn(sql),
        };
      }
    );

    expect(result.before).toBe(3);
    // What was let go at the door is gone, and what was looked at is a cost.
    expect(
      result.letters.map(({ name, status, text }) => ({ name, status, text }))
    ).toStrictEqual([
      { name: null, status: "forgotten", text: null },
      { name: "Moss", status: "waiting", text: SEA },
    ]);
    expect(result.costs).toStrictEqual([
      { dollars: SPEND.dollars },
      { dollars: SPEND.dollars },
    ]);
  });
});

describe("the key a post office knows Pikku by", () => {
  it("is shown at the address a post office reads it from, as the public half of a key", async () => {
    const answer = await exports.default.fetch(new Request(KEY_AT));
    const key = await readKey();

    expect(answer.status).toBe(200);
    expect(answer.headers.get("Cache-Control")).toBe("public, max-age=300");
    await expect(publicKeyFrom(key ?? "")).resolves.not.toBeNull();
  });

  it("is only ever read", async () => {
    const answer = await exports.default.fetch(
      new Request(KEY_AT, { method: "POST" })
    );

    expect(answer.status).toBe(404);
  });
});
