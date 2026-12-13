import { LETTERS_PER_HOUR } from "@pikku/mail/letters";
import { pairOf } from "@pikku/mail/threads";
import { DurableObject } from "cloudflare:workers";

/**
 * Where the post is kept: every letter, in its thread, and what is counted
 * at the counter. It is one Durable Object, and there is only ever one of
 * it. A letter's number has to come after that of every letter before it,
 * and a creature's allowance has to be counted with nobody posting in
 * between. An object that does one thing at a time makes both true with no
 * lock. Each thing it does here is done in one go, with nothing awaited
 * part of the way through.
 *
 * It believes what it is told. The Worker has already checked who is
 * posting, to whom, and what the words are, and nothing else can reach it.
 */

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** How many days of posting and refusing the postmaster is shown. */
export const LEDGER_DAYS = 14;

/** How many of the letters that were taken down the postmaster is shown. */
const TAKEN_DOWN_SHOWN = 50;

const TABLES = `
  CREATE TABLE IF NOT EXISTS letters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender TEXT NOT NULL,
    recipient TEXT NOT NULL,
    low TEXT NOT NULL,
    high TEXT NOT NULL,
    body TEXT NOT NULL,
    posted_at INTEGER NOT NULL,
    taken_down_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS letters_by_recipient ON letters (recipient, id);
  CREATE INDEX IF NOT EXISTS letters_by_thread ON letters (low, high, id);
  CREATE INDEX IF NOT EXISTS letters_by_sender ON letters (sender, posted_at);

  CREATE TABLE IF NOT EXISTS tokens (
    issuer TEXT NOT NULL,
    id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY (issuer, id)
  );

  CREATE TABLE IF NOT EXISTS refusals (
    sender TEXT NOT NULL,
    why TEXT NOT NULL,
    day INTEGER NOT NULL,
    letters INTEGER NOT NULL,
    PRIMARY KEY (sender, why, day)
  );

  CREATE TABLE IF NOT EXISTS suspensions (
    domain TEXT PRIMARY KEY,
    since INTEGER NOT NULL
  );
`;

/** A letter, as it is kept. Times are in milliseconds. */
export interface Letter {
  body: string;
  from: string;
  /** Its number, which is greater than that of every letter before it. */
  id: number;
  postedAt: number;
  to: string;
}

/**
 * A thread: the two creatures in it, in the order of the alphabet, and how
 * much has been said.
 */
export interface Thread {
  first: string;
  lastPostedAt: number;
  letters: number;
  second: string;
}

/** Why a creature may not post at all just now. */
export type Barred = "over_allowance" | "suspended";

/** Why a letter was turned away at the counter. */
export type Refusal = Barred | "empty" | "has_address" | "not_fit" | "too_long";

/** A creature asking to post, with the token it asked with. */
export interface Asking {
  expiresAt: number;
  from: string;
  now: number;
  tokenId: string;
}

/** Whether a creature may go on to post. */
export type Admitted = { ok: true } | { ok: false; why: Barred | "used_token" };

/** A letter that has passed the counter. */
export interface Posting {
  body: string;
  from: string;
  now: number;
  to: string;
}

/** A letter filed in its thread, or why it could not be. */
export type Filed = { ok: true; letter: Letter } | { ok: false; why: Barred };

/** Which letters of a thread are asked for. */
export interface Page {
  /** Only letters after this one, oldest first. */
  after: number | null;
  /** Only letters before this one: the last of them, oldest first. */
  before: number | null;
  limit: number;
}

/** A letter that was taken down, which only the postmaster is shown. */
export interface TakenDown {
  body: string;
  from: string;
  id: number;
  takenDownAt: number;
  to: string;
}

/** What the postmaster is shown. */
export interface Ledger {
  /** Letters filed, by creature and by day. */
  posted: { day: number; from: string; letters: number }[];
  /** Letters turned away, by creature, by day and by why. */
  refused: { day: number; from: string; letters: number; why: string }[];
  /** The creatures that may not post, and since when. */
  suspended: { domain: string; since: number }[];
  /** The letters that were taken down, the one taken down last first. */
  takenDown: TakenDown[];
}

// What SQLite hands back. They are types and not interfaces so that they
// can be given to `exec`, which asks for rows of any columns at all.
/* oxlint-disable typescript/consistent-type-definitions */
type LetterRow = {
  body: string;
  id: number;
  posted_at: number;
  recipient: string;
  sender: string;
};

type ThreadRow = { high: string; last: number; letters: number; low: string };

type PostedRow = { day: number; letters: number; sender: string };

type RefusedRow = { day: number; letters: number; sender: string; why: string };

type SuspendedRow = { domain: string; since: number };

type TakenDownRow = {
  body: string;
  id: number;
  recipient: string;
  sender: string;
  taken_down_at: number;
};
/* oxlint-enable typescript/consistent-type-definitions */

const LETTER_COLUMNS = "id, sender, recipient, body, posted_at";

const asLetter = (row: LetterRow): Letter => ({
  body: row.body,
  from: row.sender,
  id: row.id,
  postedAt: row.posted_at,
  to: row.recipient,
});

const dayOf = (at: number): number => Math.floor(at / DAY_MS) * DAY_MS;

export class PostOffice extends DurableObject<Env> {
  readonly #sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.#sql = ctx.storage.sql;
    this.#sql.exec(TABLES);
  }

  /** Why a creature may not post just now, if it may not. */
  #barred(from: string, now: number): Barred | null {
    const suspended = this.#sql
      .exec("SELECT 1 FROM suspensions WHERE domain = ?", from)
      .toArray();

    if (suspended.length > 0) {
      return "suspended";
    }

    const { letters } = this.#sql
      .exec<{ letters: number }>(
        `SELECT COUNT(*) AS letters FROM letters
         WHERE sender = ? AND posted_at > ?`,
        from,
        now - HOUR_MS
      )
      .one();

    return letters >= LETTERS_PER_HOUR ? "over_allowance" : null;
  }

  /**
   * Notes that a letter was turned away: from which creature, on which
   * day and why. The letter is not kept, and neither is each refusal, only
   * how many there were.
   */
  refuse(from: string, why: Refusal, now: number): void {
    this.#sql.exec(
      `INSERT INTO refusals (sender, why, day, letters) VALUES (?, ?, ?, 1)
       ON CONFLICT (sender, why, day) DO UPDATE SET letters = letters + 1`,
      from,
      why,
      dayOf(now)
    );
  }

  /**
   * Takes a creature's token, once. A token that has been taken before
   * counts for nothing, so that nobody who saw one go by can post with it
   * again. Then says whether the creature may post at all, before anything
   * is spent on checking its words.
   */
  admit(asking: Asking): Admitted {
    // A token that has run out is turned away by its own date, so it need
    // not be remembered any longer.
    this.#sql.exec("DELETE FROM tokens WHERE expires_at <= ?", asking.now);

    const taken = this.#sql
      .exec(
        `INSERT OR IGNORE INTO tokens (issuer, id, expires_at)
         VALUES (?, ?, ?) RETURNING id`,
        asking.from,
        asking.tokenId,
        asking.expiresAt
      )
      .toArray();

    if (taken.length === 0) {
      return { ok: false, why: "used_token" };
    }

    const why = this.#barred(asking.from, asking.now);

    if (why === null) {
      return { ok: true };
    }

    this.refuse(asking.from, why, asking.now);

    return { ok: false, why };
  }

  /**
   * Files a letter in the thread between its two creatures. Whether its
   * sender may post is looked at again, here, where nothing can come in
   * between the looking and the filing.
   */
  file(posting: Posting): Filed {
    const why = this.#barred(posting.from, posting.now);

    if (why !== null) {
      this.refuse(posting.from, why, posting.now);

      return { ok: false, why };
    }

    const [low, high] = pairOf(posting.from, posting.to);

    const row = this.#sql
      .exec<LetterRow>(
        `INSERT INTO letters (sender, recipient, low, high, body, posted_at)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING ${LETTER_COLUMNS}`,
        posting.from,
        posting.to,
        low,
        high,
        posting.body,
        posting.now
      )
      .one();

    return { letter: asLetter(row), ok: true };
  }

  /** The letters written to a creature after one it has read, oldest first. */
  mailFor(to: string, after: number, limit: number): Letter[] {
    return this.#sql
      .exec<LetterRow>(
        `SELECT ${LETTER_COLUMNS} FROM letters
         WHERE recipient = ? AND id > ? AND taken_down_at IS NULL
         ORDER BY id LIMIT ?`,
        to,
        after,
        limit
      )
      .toArray()
      .map(asLetter);
  }

  /**
   * Some of the thread between two creatures, oldest first: the letters
   * after one, or the last of those before one, or with neither named the
   * last of them all.
   */
  thread(one: string, other: string, page: Page): Letter[] {
    const [low, high] = pairOf(one, other);

    if (page.after !== null) {
      return this.#sql
        .exec<LetterRow>(
          `SELECT ${LETTER_COLUMNS} FROM letters
           WHERE low = ? AND high = ? AND id > ? AND taken_down_at IS NULL
           ORDER BY id LIMIT ?`,
          low,
          high,
          page.after,
          page.limit
        )
        .toArray()
        .map(asLetter);
    }

    return this.#sql
      .exec<LetterRow>(
        `SELECT ${LETTER_COLUMNS} FROM letters
         WHERE low = ? AND high = ? AND id < ? AND taken_down_at IS NULL
         ORDER BY id DESC LIMIT ?`,
        low,
        high,
        page.before ?? Number.MAX_SAFE_INTEGER,
        page.limit
      )
      .toArray()
      .map(asLetter)
      .toReversed();
  }

  /** The letters posted last, in any thread, the newest first. */
  latest(limit: number): Letter[] {
    return this.#sql
      .exec<LetterRow>(
        `SELECT ${LETTER_COLUMNS} FROM letters
         WHERE taken_down_at IS NULL ORDER BY id DESC LIMIT ?`,
        limit
      )
      .toArray()
      .map(asLetter);
  }

  /**
   * Every thread, the one written in last first. With a creature named,
   * only the threads that creature is in.
   */
  threads(of: string | null): Thread[] {
    return this.#sql
      .exec<ThreadRow>(
        `SELECT low, high, COUNT(*) AS letters, MAX(posted_at) AS last
         FROM letters
         WHERE taken_down_at IS NULL AND (? IS NULL OR low = ? OR high = ?)
         GROUP BY low, high ORDER BY last DESC, low, high`,
        of,
        of,
        of
      )
      .toArray()
      .map((row) => ({
        first: row.low,
        lastPostedAt: row.last,
        letters: row.letters,
        second: row.high,
      }));
  }

  /** What has been posted and turned away of late, and what is held back. */
  ledger(now: number): Ledger {
    const since = dayOf(now) - (LEDGER_DAYS - 1) * DAY_MS;

    const posted = this.#sql
      .exec<PostedRow>(
        `SELECT sender, posted_at / ${DAY_MS} * ${DAY_MS} AS day,
           COUNT(*) AS letters
         FROM letters WHERE posted_at >= ?
         GROUP BY sender, day ORDER BY day DESC, sender`,
        since
      )
      .toArray();

    const refused = this.#sql
      .exec<RefusedRow>(
        `SELECT sender, why, day, letters FROM refusals WHERE day >= ?
         ORDER BY day DESC, sender, why`,
        since
      )
      .toArray();

    const suspended = this.#sql
      .exec<SuspendedRow>(
        "SELECT domain, since FROM suspensions ORDER BY domain"
      )
      .toArray();

    const takenDown = this.#sql
      .exec<TakenDownRow>(
        `SELECT id, sender, recipient, body, taken_down_at FROM letters
         WHERE taken_down_at IS NOT NULL
         ORDER BY taken_down_at DESC, id DESC LIMIT ${TAKEN_DOWN_SHOWN}`
      )
      .toArray();

    return {
      posted: posted.map((row) => ({
        day: row.day,
        from: row.sender,
        letters: row.letters,
      })),
      refused: refused.map((row) => ({
        day: row.day,
        from: row.sender,
        letters: row.letters,
        why: row.why,
      })),
      suspended,
      takenDown: takenDown.map((row) => ({
        body: row.body,
        from: row.sender,
        id: row.id,
        takenDownAt: row.taken_down_at,
        to: row.recipient,
      })),
    };
  }

  /** Stops a creature posting, from now. What it has posted stays. */
  suspend(domain: string, now: number): void {
    this.#sql.exec(
      "INSERT OR IGNORE INTO suspensions (domain, since) VALUES (?, ?)",
      domain,
      now
    );
  }

  /** Lets a creature post again. */
  restore(domain: string): void {
    this.#sql.exec("DELETE FROM suspensions WHERE domain = ?", domain);
  }

  /** Takes a letter down, so that nobody is shown it. False if it is not up. */
  takeDown(id: number, now: number): boolean {
    return (
      this.#sql
        .exec(
          `UPDATE letters SET taken_down_at = ?
           WHERE id = ? AND taken_down_at IS NULL RETURNING id`,
          now,
          id
        )
        .toArray().length > 0
    );
  }

  /** Puts back a letter that was taken down. False if it was not down. */
  putBack(id: number): boolean {
    return (
      this.#sql
        .exec(
          `UPDATE letters SET taken_down_at = NULL
           WHERE id = ? AND taken_down_at IS NOT NULL RETURNING id`,
          id
        )
        .toArray().length > 0
    );
  }
}
