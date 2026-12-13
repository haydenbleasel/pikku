import type { Dropped } from "../mail.ts";
import type { Spend } from "../mind/mind.ts";
import { spendColumns } from "./store.ts";

/**
 * The letters written to Pikku by other creatures, and the letters Pikku
 * has written to them.
 *
 * A letter to Pikku is taken in from the post office, looked at as a note
 * in the letterbox is, and then waits in the letterbox for Pikku to
 * collect, or is let go. Once Pikku has read one it is named as not yet
 * answered, until Pikku writes to whoever wrote it or it has waited long
 * enough. A letter of Pikku's is queued with the action that asked for it,
 * posted once, and told to Pikku and to anyone watching.
 */

/** A letter to Pikku, as it is taken in. */
export interface Taken {
  /** The post office's number for it. */
  id: number;
  /** The domain of whoever wrote it. */
  domain: string;
  /** What they are called. Null for one that is not kept. */
  name: string | null;
  /** What it says, tidied. Null for one that is not kept. */
  text: string | null;
  realAt: number;
  /** Why it was let go at the door, or null if it is to be looked at. */
  why: Dropped | null;
}

/**
 * Writes down a letter to Pikku: one to be looked at, or one that was let
 * go at the door, which is kept without its words so that it is counted
 * and never read twice.
 */
export const takeLetter = (sql: SqlStorage, taken: Taken): void => {
  sql.exec(
    `INSERT OR IGNORE INTO mail_in
       (id, domain, name, text, real_at, status, why)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    taken.id,
    taken.domain,
    taken.name,
    taken.text,
    taken.realAt,
    taken.why === null ? "new" : "dropped",
    taken.why
  );
};

const count = (
  sql: SqlStorage,
  query: string,
  ...values: (string | number)[]
) => sql.exec<{ count: number }>(query, ...values).one().count;

/** A letter that was taken in to be looked at, whatever came of the look. */
const LOOKED_AT = "(why IS NULL OR judged_real_at IS NOT NULL)";

/** How many letters the post office has handed over since a real time. */
export const lettersTakenSince = (sql: SqlStorage, realAt: number): number =>
  count(
    sql,
    "SELECT COUNT(*) AS count FROM mail_in WHERE real_at >= ?",
    realAt
  );

/**
 * How many letters have been taken in to be looked at since a real time,
 * from everyone. One let go at the door costs nothing and is not counted.
 */
export const lettersLookedAtSince = (sql: SqlStorage, realAt: number): number =>
  count(
    sql,
    `SELECT COUNT(*) AS count FROM mail_in WHERE real_at >= ? AND ${LOOKED_AT}`,
    realAt
  );

/** How many of them were from one creature. */
export const lettersLookedAtFrom = (
  sql: SqlStorage,
  domain: string,
  realAt: number
): number =>
  count(
    sql,
    `SELECT COUNT(*) AS count FROM mail_in
     WHERE domain = ? AND real_at >= ? AND ${LOOKED_AT}`,
    domain,
    realAt
  );

/** How many letters are held that Pikku has not collected. */
export const lettersHeld = (sql: SqlStorage): number =>
  count(
    sql,
    `SELECT COUNT(*) AS count FROM mail_in
     WHERE status IN ('new', 'judging', 'waiting')`
  );

/** A letter to Pikku that is to be looked at. */
// A type alias, not an interface, so it fits the row type SQLite expects.
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Arrived = {
  id: number;
  domain: string;
  name: string;
  text: string;
};

/**
 * The letter that has waited longest to be looked at, if there is one. One
 * that went wrong is left a while before it is looked at again.
 */
export const nextLetter = (
  sql: SqlStorage,
  realAt: number,
  retryMs: number
): Arrived | null => {
  const [row] = sql
    .exec<Arrived>(
      `SELECT id, domain, name, text FROM mail_in
       WHERE status = 'new'
         AND (judged_real_at IS NULL OR judged_real_at <= ?)
       ORDER BY id LIMIT 1`,
      realAt - retryMs
    )
    .toArray();

  return row ?? null;
};

export const beginLooking = (sql: SqlStorage, id: number): void => {
  sql.exec("UPDATE mail_in SET status = 'judging' WHERE id = ?", id);
};

/**
 * Puts back any letter that was being looked at. It is called when the
 * server starts, by which time whatever was doing the looking has gone.
 */
export const abandonLooking = (sql: SqlStorage): void => {
  sql.exec("UPDATE mail_in SET status = 'new' WHERE status = 'judging'");
};

/** How looking at a letter ended. */
export interface Looked {
  /** Why it is let go, or null if it is to wait in the letterbox. */
  why: Dropped | null;
  /** Whether the looking itself went wrong, so that it may be tried again. */
  failed: boolean;
  /** How many times it may be looked at in all. */
  attempts: number;
  realAt: number;
  spend: Spend | null;
}

/**
 * Writes down what came of looking at a letter. One that could not be
 * looked at goes back to be tried again, until it has been tried enough.
 * What it cost is added to what earlier tries cost.
 */
export const endLooking = (
  sql: SqlStorage,
  id: number,
  looked: Looked
): void => {
  const [model, input, cached, output, reasoning, dollars] = spendColumns(
    looked.spend
  );

  sql.exec(
    `UPDATE mail_in
     SET attempts = attempts + 1,
         judged_real_at = ?,
         model = COALESCE(?, model),
         input_tokens = input_tokens + ?,
         cached_tokens = cached_tokens + ?,
         output_tokens = output_tokens + ?,
         reasoning_tokens = reasoning_tokens + ?,
         dollars = dollars + ?
     WHERE id = ?`,
    looked.realAt,
    model,
    input,
    cached,
    output,
    reasoning,
    dollars,
    id
  );

  if (looked.failed) {
    sql.exec(
      `UPDATE mail_in
       SET status = CASE WHEN attempts >= ? THEN 'dropped' ELSE 'new' END,
           why = CASE WHEN attempts >= ? THEN 'lost' ELSE NULL END,
           text = CASE WHEN attempts >= ? THEN NULL ELSE text END
       WHERE id = ? AND status = 'judging'`,
      looked.attempts,
      looked.attempts,
      looked.attempts,
      id
    );

    return;
  }

  sql.exec(
    `UPDATE mail_in
     SET status = ?, why = ?, text = CASE WHEN ? THEN text ELSE NULL END
     WHERE id = ? AND status = 'judging'`,
    looked.why === null ? "waiting" : "dropped",
    looked.why,
    looked.why === null ? 1 : 0,
    id
  );
};

/** How many letters are in the letterbox, for Pikku to collect. */
export const lettersWaiting = (sql: SqlStorage): number =>
  count(sql, "SELECT COUNT(*) AS count FROM mail_in WHERE status = 'waiting'");

/** The letters in the letterbox, oldest first. */
export const waitingLetters = (sql: SqlStorage): Arrived[] =>
  sql
    .exec<Arrived>(
      `SELECT id, domain, name, text FROM mail_in
       WHERE status = 'waiting' ORDER BY id`
    )
    .toArray();

/**
 * Marks a letter as one Pikku has collected and been told of. From then on
 * it is one Pikku has read and not answered.
 */
export const markLetterRead = (
  sql: SqlStorage,
  id: number,
  told: { at: number; realAt: number }
): void => {
  sql.exec(
    `UPDATE mail_in SET status = 'read', told_at = ?, told_real_at = ?
     WHERE id = ? AND status = 'waiting'`,
    told.at,
    told.realAt,
    id
  );
};

/** The letters Pikku has read and not answered, oldest first. */
export const unansweredLetters = (sql: SqlStorage): Arrived[] =>
  sql
    .exec<Arrived>(
      `SELECT id, domain, name, text FROM mail_in
       WHERE status = 'read' ORDER BY id`
    )
    .toArray();

/** Lets go of what Pikku read before a real time and never answered. */
export const lapseLetters = (sql: SqlStorage, before: number): number =>
  sql.exec(
    `UPDATE mail_in SET status = 'lapsed'
     WHERE status = 'read' AND told_real_at < ?`,
    before
  ).rowsWritten;

/**
 * Forgets every letter taken in before a real time that is done with:
 * answered, let go or lapsed. One that was looked at is kept as what
 * looking at it cost and nothing more, so that what has been spent never
 * grows less. The rest go altogether. It answers with how many were
 * forgotten.
 */
export const forgetLetters = (sql: SqlStorage, before: number): number => {
  const emptied = sql.exec(
    `UPDATE mail_in SET name = NULL, text = NULL, status = 'forgotten'
     WHERE real_at < ? AND judged_real_at IS NOT NULL
       AND status NOT IN ('new', 'judging', 'waiting', 'read', 'forgotten')`,
    before
  ).rowsWritten;

  const gone = sql.exec(
    `DELETE FROM mail_in
     WHERE real_at < ? AND judged_real_at IS NULL
       AND status NOT IN ('new', 'judging', 'waiting', 'read')`,
    before
  ).rowsWritten;

  return emptied + gone;
};

/** A letter Pikku sat down to write. */
export interface Drafted {
  /** The call that asked for it. One call is one letter. */
  callId: string;
  day: number;
  at: number;
  realAt: number;
  /** The domain of the creature it is to, and what that creature is called. */
  domain: string;
  name: string;
  text: string;
}

/**
 * Puts a letter in the queue, and marks whatever its reader wrote to Pikku
 * as answered. It is written with the action that asked for it, so a
 * letter is queued exactly once however the turn then goes.
 */
export const queueLetter = (sql: SqlStorage, drafted: Drafted): void => {
  sql.exec(
    `INSERT OR IGNORE INTO mail_out
       (call_id, day, at, real_at, domain, name, text, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'pending')`,
    drafted.callId,
    drafted.day,
    drafted.at,
    drafted.realAt,
    drafted.domain,
    drafted.name,
    drafted.text
  );

  sql.exec(
    "UPDATE mail_in SET status = 'answered' WHERE status = 'read' AND domain = ?",
    drafted.domain
  );
};

/** A letter of Pikku's that is waiting to be posted. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Queued = {
  id: number;
  domain: string;
  text: string;
};

/**
 * The letter that has waited longest to be posted, of those Pikku sat down
 * to write at or before a moment of the island's time, if there is one. A
 * letter is not posted while Pikku is still at the desk writing it.
 */
export const nextLetterOut = (sql: SqlStorage, by: number): Queued | null => {
  const [row] = sql
    .exec<Queued>(
      `SELECT id, domain, text FROM mail_out
       WHERE status = 'pending' AND at <= ? ORDER BY id LIMIT 1`,
      by
    )
    .toArray();

  return row ?? null;
};

export const beginPosting = (sql: SqlStorage, id: number): void => {
  sql.exec("UPDATE mail_out SET status = 'sending' WHERE id = ?", id);
};

/**
 * Writes down how posting a letter ended: the number the post office gave
 * it, or why it did not go.
 */
export const endPosting = (
  sql: SqlStorage,
  id: number,
  end: { letter: number | null; error: string | null }
): void => {
  sql.exec(
    "UPDATE mail_out SET status = ?, letter = ?, error = ? WHERE id = ?",
    end.letter === null ? "failed" : "sent",
    end.letter,
    end.error,
    id
  );
};

/**
 * Gives up on any letter that was being posted. It is called when the
 * server starts. Such a letter may have gone or may not have, and it is
 * never posted again: two of one letter would be worse than none.
 */
export const abandonPosting = (sql: SqlStorage): void => {
  sql.exec(
    `UPDATE mail_out
     SET status = 'failed',
         error = 'Interrupted by a restart. It may have gone.'
     WHERE status = 'sending'`
  );
};

/** A letter of Pikku's that is over, posted or not. */
// oxlint-disable-next-line typescript/consistent-type-definitions
export type Over = {
  id: number;
  domain: string;
  name: string;
  text: string;
  /** The number the post office gave it. Null if it did not go. */
  letter: number | null;
};

/** The letters that are over, posted or not, that Pikku has not been told about. */
export const untoldPosted = (sql: SqlStorage): Over[] =>
  sql
    .exec<Over>(
      `SELECT id, domain, name, text, letter FROM mail_out
       WHERE told_at IS NULL AND status IN ('sent', 'failed') ORDER BY id`
    )
    .toArray();

export const markPostedTold = (
  sql: SqlStorage,
  id: number,
  at: number
): void => {
  sql.exec("UPDATE mail_out SET told_at = ? WHERE id = ?", at, id);
};

/**
 * How many letters Pikku has sat down to write on a day of its life. Every
 * one counts, whether or not it went: the day's share is of goes at
 * writing one.
 */
export const lettersWrittenOn = (sql: SqlStorage, day: number): number =>
  count(sql, "SELECT COUNT(*) AS count FROM mail_out WHERE day = ?", day);

/** The last letter of Pikku's that went to a creature, and when it was written. */
export const lastWrittenTo = (
  sql: SqlStorage,
  domain: string
): { text: string; at: number } | null => {
  const [row] = sql
    .exec<{ text: string; at: number }>(
      `SELECT text, at FROM mail_out
       WHERE domain = ? AND status = 'sent' ORDER BY id DESC LIMIT 1`,
      domain
    )
    .toArray();

  return row ?? null;
};
