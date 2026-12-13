import type {
  AdminPage,
  Busy,
  MailSeen,
  TurnSeen,
  XSeen,
} from "../../world/admin.ts";
import { formatClock } from "../../world/clock.ts";
import { LETTERS_PER_DAY } from "../../world/letters.ts";
import { POSTS_PER_DAY, REPLIES_PER_DAY } from "../../world/posts.ts";

/**
 * How the admin page says things: money, lengths of time, and what the loop
 * is up to.
 */

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Below this much, an amount of money is given to a tenth of a cent. */
const SMALL_DOLLARS = 0.1;

/** An amount of money. Small amounts are given more closely. */
export const dollars = (amount: number): string => {
  if (amount === 0) {
    return "$0";
  }

  return `$${amount.toFixed(amount < SMALL_DOLLARS ? 3 : 2)}`;
};

/** A length of real time, in the largest unit that fits it. */
export const span = (ms: number): string => {
  const steps: [number, string][] = [
    [DAY, "d"],
    [HOUR, "h"],
    [MINUTE, "min"],
    [SECOND, "s"],
  ];

  const [size, unit] = steps.find(([step]) => ms >= step) ?? [SECOND, "s"];

  return `${Math.max(0, Math.floor(ms / size))} ${unit}`;
};

/** Anything more recent than this happened just now. */
const JUST_NOW = 2 * SECOND;

/** How long before the page was read something happened. */
export const ago = (now: number, then: number): string =>
  now - then < JUST_NOW ? "just now" : `${span(now - then)} ago`;

/** How long after the page was read something will happen. */
export const until = (now: number, then: number): string =>
  `in ${span(then - now)}`;

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

/** A real day, by its date in UTC, which is the day money is counted by. */
export const dayLabel = (dayStart: number): string => DATE.format(dayStart);

/** A share of a whole, as a percentage. */
export const share = (part: number | null): string =>
  part === null ? "Not known yet" : `${Math.round(part * 100)}%`;

/** A turn from the log, in a line. */
export const describeTurn = (turn: TurnSeen | null, now: number): string => {
  if (turn === null) {
    return "None yet";
  }

  const when = `${ago(now, turn.realAt)}, took ${span(turn.ms)}`;

  return turn.ok
    ? `${when}: ${turn.action ?? "no action"}`
    : `${when}, failed: ${turn.error ?? "no reason given"}`;
};

const BUSY: Readonly<Record<Busy, string>> = {
  gift: "looking at a gift",
  heartbeat: "a turn",
  letter: "posting a letter",
  mail: "collecting the post",
  make: "making something",
  mentions: "reading what was written to Pikku on X",
  post: "sending a post to X",
  read: "looking something up",
  sleep: "going over the day",
};

/** What is under way beside the world itself, in a line. */
export const describeBusy = (busy: readonly Busy[]): string =>
  busy.length === 0 ? "Nothing" : busy.map((name) => BUSY[name]).join(", ");

/** Whether the loop is being driven, going by its last tick. */
export const describeTick = (page: AdminPage): string =>
  page.loop.tickedAt === null
    ? "Not since the last restart"
    : ago(page.now, page.loop.tickedAt);

/** Whether Pikku is running, and if not why not, in a sentence. */
export const describeState = (page: AdminPage): string => {
  if (page.paused !== null) {
    return `Paused ${ago(page.now, page.paused.since)}. Pikku sleeps until resumed, and nothing that costs money is started.`;
  }

  if (page.money.spent) {
    return "The day’s money is spent. Pikku is in bed until the next day begins.";
  }

  return page.loop.standIn
    ? "Running on the scripted stand-in, which costs nothing."
    : "Running.";
};

/** Where word of trouble is sent, for saying that it is not set. */
const NOBODY = "ALERT_WEBHOOK_URL is not set";

/**
 * What the watch over Pikku makes of things, and whether anyone is told. A
 * Pikku from before there was a watch keeps none, and a paused Pikku is as
 * its keeper left it, so it is not watched.
 */
export const describeWatch = ({ paused, watch }: AdminPage): string => {
  if (watch === undefined) {
    return "This Pikku keeps no watch yet.";
  }

  if (paused !== null) {
    return "Not kept while Pikku is paused.";
  }

  if (watch.trouble !== null) {
    return watch.tells
      ? watch.trouble
      : `${watch.trouble} Nobody is told: ${NOBODY}.`;
  }

  return watch.tells
    ? "All is well. Word is sent if that changes."
    : `All is well. Nobody is told if that changes: ${NOBODY}.`;
};

/** What has been spent today, against the limit if there is one. */
export const describeSpent = (money: AdminPage["money"]): string =>
  money.budget === null
    ? `${dollars(money.spentToday)}, with no limit`
    : `${dollars(money.spentToday)} of ${dollars(money.budget)}`;

/** The island's time and the day of Pikku's life. */
export const describeIsland = (island: AdminPage["island"]): string =>
  `${formatClock(island.at)}, day ${island.day}`;

/** Whether Pikku has a name on X and is signed in under it, in a line. */
export const describeX = (x: XSeen, now: number): string => {
  if (x.handle === null) {
    return "Not set up. Pikku has no name there until X_HANDLE and the app\u2019s two keys are set.";
  }

  return x.account === null
    ? `Not signed in. Pikku is to be @${x.handle} there.`
    : `Signed in as @${x.account.handle}, ${ago(now, x.account.since)}.`;
};

/** What last went wrong at X, and how long ago, if anything has. */
export const describeXTrouble = (x: XSeen, now: number): string | null =>
  x.trouble === null ? null : `${x.trouble.why} (${ago(now, x.trouble.at)})`;

/** What has been written on X today, by Pikku and to Pikku, in a line. */
export const describeXDay = (x: XSeen): string =>
  `${x.posts} of ${POSTS_PER_DAY} posts and ${x.replies} of ${REPLIES_PER_DAY} answers written. ${x.waiting} waiting for an answer. ${x.read} read from X.`;

/** A few names as they are said in a sentence. */
const AND = new Intl.ListFormat("en", { type: "conjunction" });

/**
 * Whether Pikku has any post, in a line: which post office it writes
 * through and who is on its roster to write to.
 */
export const describeMail = (mail: MailSeen): string => {
  if (mail.office === null || mail.domain === null) {
    return "Not set up. Pikku has no post until MAIL_OFFICE, MAIL_DOMAIN and the secret MAIL_KEY are set.";
  }

  if (!mail.listed) {
    return `Not on the roster. ${mail.office} does not list ${mail.domain}, so Pikku has nobody to write to.`;
  }

  return mail.creatures.length === 0
    ? `On the roster of ${mail.office} as ${mail.domain}, with nobody else on it yet.`
    : `On the roster of ${mail.office} as ${mail.domain}, and can write to ${AND.format(mail.creatures)}.`;
};

/** What last went wrong with the post, and how long ago, if anything has. */
export const describeMailTrouble = (
  mail: MailSeen,
  now: number
): string | null =>
  mail.trouble === null
    ? null
    : `${mail.trouble.why} (${ago(now, mail.trouble.at)})`;

/** What has come and gone by post today, in a line. */
export const describeMailDay = (mail: MailSeen): string =>
  `${mail.written} of ${LETTERS_PER_DAY} letters written. ${mail.waiting} in the letterbox, and ${mail.unanswered} read and not answered. ${mail.read} handed over by the post office.`;

/**
 * How a sign-in to X ended, as the page says it to whoever X has just sent
 * back. The word comes from the address, so it is looked up and never shown
 * as it came.
 */
const RETURNED: ReadonlyMap<string, string> = new Map([
  ["connected", "Pikku is signed in to X."],
  [
    "expired",
    "That sign-in to X was no longer under way, so nothing has changed. Begin it again from here.",
  ],
  [
    "failed",
    "X would not go through with the sign-in, so nothing has changed. The Worker\u2019s logs say why.",
  ],
  ["refused", "The sign-in was turned down at X, so nothing has changed."],
  [
    "wrong",
    "That was not the account Pikku is to have, so nothing was kept. Sign in to X as the right one, and begin again from here.",
  ],
]);

/** What to say to someone X has just sent back, going by the page's address. */
export const returnedFromX = (search: string): string | null =>
  RETURNED.get(new URLSearchParams(search).get("x") ?? "") ?? null;
