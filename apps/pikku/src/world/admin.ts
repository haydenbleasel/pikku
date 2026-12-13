import type { GiftFate, GiftKind } from "./gifts.ts";
import type { PlaceId } from "./map.ts";

/**
 * What an admin is shown and may ask for. Only whoever holds the admin
 * secret ever sees any of it.
 */

/** The longest thing that can be made to happen on the island, in characters. */
export const HAPPENING_MAX_LENGTH = 200;

/** How many days of spending the admin page is shown. */
export const SPEND_DAYS_SHOWN = 14;

/** How many turns that went wrong the admin page is shown. */
export const FAILURES_SHOWN = 5;

/** What one real day cost, in dollars, by what the money went on. */
export interface SpendDay {
  /** The real time the day began, at midnight UTC. */
  dayStart: number;
  /** The mind's turns. */
  mind: number;
  /** Going over each day while Pikku sleeps. */
  sleep: number;
  /** Looking things up on the web. */
  reading: number;
  /** Looking at what visitors left. */
  gifts: number;
  /** Making things at the workbench. */
  making: number;
  total: number;
  /** How many turns the mind took that day. */
  turns: number;
}

/** A turn the mind was given, as the turn log has it. */
export interface TurnSeen {
  /** The real time it began. */
  realAt: number;
  ok: boolean;
  error: string | null;
  /** How long it took, in real milliseconds. */
  ms: number;
  action: string | null;
}

/**
 * Work beside the mind that can be under way. `post` and `mentions` are on
 * X: a post being sent, and what has been written to Pikku being read or
 * looked at. `letter` and `mail` are at the post office: a letter of
 * Pikku's being posted, and the mail being collected or looked at.
 */
export type Busy =
  | "heartbeat"
  | "sleep"
  | "read"
  | "gift"
  | "make"
  | "post"
  | "mentions"
  | "letter"
  | "mail";

/** Where X sends someone back to once they have said yes or no to a sign-in. */
export const X_CALLBACK = "/api/x/callback";

/**
 * How a sign-in to X ended: Pikku is signed in, the person said no, the
 * sign-in was not one that was under way or took too long, the account was
 * not the one Pikku is to have, or X would not go through with it.
 */
export const X_OUTCOMES = [
  "connected",
  "refused",
  "expired",
  "wrong",
  "failed",
] as const;

export type XOutcome = (typeof X_OUTCOMES)[number];

/**
 * What comes of asking to sign Pikku in to X: the address to go to, to say
 * yes there, or that X is not set up.
 */
export type XConnect = { ok: true; url: string } | { ok: false; why: "off" };

/** The furthest back a look back may go, in hours before the sign-in: a week. */
export const LOOK_BACK_MOST_HOURS = 168;

/**
 * What comes of asking Pikku to read what was written to it on X before it
 * was signed in: the real times it will read between, or why it will not.
 * Either Pikku is not signed in, or the hours asked for are not a whole
 * number of them, from one to the most.
 */
export type LookBack =
  | { ok: true; from: number; until: number }
  | { ok: false; why: "off" | "hours" };

/** Pikku's name on X, as an admin is shown it. */
export interface XSeen {
  /**
   * The one name Pikku may be signed in under, as it is set. Null if X is
   * not set up: the name or one of the app's two keys is missing.
   */
  handle: string | null;
  /** Who Pikku is signed in as, and since what real time. */
  account: { handle: string; since: number } | null;
  /** How many posts of its own Pikku has written today, of how many. */
  posts: number;
  /** How many answers Pikku has given today. */
  replies: number;
  /** How many things written to Pikku are waiting for an answer. */
  waiting: number;
  /** How many posts X has handed over today, which is what it charges for. */
  read: number;
  /**
   * What went wrong the last time asking X for something went wrong, and
   * the real time it did. Null if nothing has since Pikku was last signed
   * in or out.
   */
  trouble: { why: string; at: number } | null;
}

/** Pikku's post, as an admin is shown it. */
export interface MailSeen {
  /**
   * Where the post office is, as it is set. Null if there is no post: the
   * address, the domain or the key is missing, or is not what it should be.
   */
  office: string | null;
  /** The domain Pikku is on the post office's roster as, as it is set. */
  domain: string | null;
  /**
   * Whether the post office has Pikku on its roster, as it last said. Until
   * it has, Pikku is offered nobody to write to.
   */
  listed: boolean;
  /** The names of the other creatures on the roster, as it last said. */
  creatures: string[];
  /** How many letters Pikku has written today. */
  written: number;
  /** How many letters are at the Post Office for Pikku to collect. */
  waiting: number;
  /** How many letters Pikku has read and not answered. */
  unanswered: number;
  /** How many letters have been taken in today. */
  read: number;
  /**
   * What went wrong the last time asking the post office for something went
   * wrong, and the real time it did. Null if nothing has since it last went
   * right.
   */
  trouble: { why: string; at: number } | null;
}

export interface AdminPage {
  /** The real time this was read. */
  now: number;
  island: {
    /** The island's time. */
    at: number;
    /** The day of Pikku's life. */
    day: number;
    /** How many of the island's milliseconds pass for each real one. */
    clockScale: number;
    /** What Pikku is doing, in a few words. */
    doing: string;
  };
  /** Since when Pikku has been paused, in real time, if Pikku is. */
  paused: { since: number } | null;
  loop: {
    /** The real time of the last tick, if there has been one since a restart. */
    tickedAt: number | null;
    /** How many turns the mind has been given, ever. */
    turns: number;
    /** The island time of the next heartbeat. */
    nextBeatAt: number;
    /** How many turns in a row have gone wrong. */
    failures: number;
    /** The turn that is under way, and how many times it has been started. */
    pending: { heartbeat: number; attempts: number } | null;
    /** The share of recent input that came from the prompt cache. */
    cachedShare: number | null;
    lastTurn: TurnSeen | null;
    /** The latest turns that went wrong, newest first. */
    failed: TurnSeen[];
    busy: Busy[];
    /** Whether the scripted stand-in is running in place of a model. */
    standIn: boolean;
  };
  money: {
    /** The most that may be spent in a day, in dollars, if there is a limit. */
    budget: number | null;
    spentToday: number;
    /** Whether Pikku is in bed because the day's money is spent. */
    spent: boolean;
    /** The real time the spending day ends. */
    dayEndsAt: number;
    /** The latest days, newest first. */
    days: SpendDay[];
    /** Everything spent since Pikku was born. */
    ever: number;
  };
  sessions: {
    /** The session the mind is in, and the day of Pikku's it was opened on. */
    mind: { id: string; day: number | null; stale: boolean } | null;
    /** The session that is making something, and what. */
    making: { id: string; what: string } | null;
  };
  models: {
    mind: string;
    sleep: string;
    reader: string;
    judge: string;
    maker: string;
  };
  /**
   * The watch kept over Pikku, which sends word when something is wrong. A
   * Pikku from before there was a watch says nothing of one.
   */
  watch?: {
    /** Whether there is anywhere set for word to be sent. */
    tells: boolean;
    /** What is wrong now, in a sentence or two, or null if nothing is. */
    trouble: string | null;
  };
  /** Pikku's name on X. A Pikku from before it could have one says nothing. */
  x?: XSeen;
  /** Pikku's post. A Pikku from before there was any says nothing. */
  mail?: MailSeen;
}

/**
 * What comes of asking for a test line to be sent where word of trouble
 * goes: it was taken, or there is nowhere set to send it, or the address
 * would not take it.
 */
export type TestTold = { ok: true } | { ok: false; why: "off" | "unsent" };

/** What comes of asking for something to happen on the island. */
export type HappeningAnswer =
  | { ok: true; text: string }
  | { ok: false; why: "empty" | "long" | "unfit" };

/** How many of the latest gifts an admin is shown, unless more are asked for. */
export const ADMIN_GIFTS_SHOWN = 20;

/** The most gifts an admin can be shown at once. */
export const ADMIN_GIFTS_MOST = 100;

/**
 * Where a gift has got to, as an admin is told it: still to be found, being
 * looked at, what became of it once Pikku had looked, turned away before it
 * reached the island, or taken off the island by an admin.
 */
export type GiftState =
  | "waiting"
  | "judging"
  | GiftFate
  | "refused"
  | "removed";

/** A gift as an admin sees it, whatever became of it. */
export interface AdminGift {
  id: string;
  kind: GiftKind;
  /** Who it is from, in their words. Empty once nothing of it is kept. */
  from: string;
  note: string | null;
  /** What the judge saw in a picture. */
  caption: string | null;
  /** Null for one that never reached the island. */
  place: PlaceId | null;
  /** The real time it was left. */
  leftAt: number;
  state: GiftState;
  /** Whether it is on the page of what Pikku has kept, for anyone to see. */
  shown: boolean;
  /** Whether a picture of it is still kept. */
  pictured: boolean;
}

/** The latest gifts, newest first. */
export interface AdminGifts {
  gifts: AdminGift[];
  /** How many things have ever been left, or tried. */
  total: number;
}

/**
 * What comes of asking for a gift to be taken off the island: the gift as it
 * was, and how many lines of the diary went with it.
 */
export type GiftRemoval =
  | { ok: true; gift: AdminGift; lines: number }
  | { ok: false; why: "unknown" | "removed" | "refused" };
