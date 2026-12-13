import type { Letter, Listed } from "@pikku/mail/door";
import { tidyLetter as setOut } from "@pikku/mail/letters";
import { isDomain, pairOf } from "@pikku/mail/threads";

import type { MailSeen } from "../world/admin.ts";
import { NO_NAME, tidyName, tidyWords } from "../world/gifts.ts";
import { LETTER_MAX_LENGTH } from "../world/letters.ts";
import { withoutCodes } from "../world/posts.ts";
import type { WorldEvent } from "../world/world.ts";
import { REAL_DAY_MS } from "./budget.ts";
import { whenOf } from "./gifts.ts";
import { clip } from "./text.ts";

/**
 * The rules for Pikku's post: what is kept about it, which of the letters
 * written to Pikku are taken in, and how what comes and goes is told on the
 * island.
 *
 * A letter is from another creature, each of which is let on to the post
 * office's roster by hand. Its words are still a stranger's words. They are
 * tidied here, then checked and judged as a note in the letterbox is, and
 * only then told to Pikku, between marks they cannot hold.
 */

/** What is kept about the post. */
export interface MailState {
  /**
   * The number of the last letter taken in. The post office is asked for
   * what was written to Pikku after it.
   */
  after: number;
  /** The real time the post office was last asked for anything. */
  askedAt: number;
  /** Who is on the post office's roster, as it last said, Pikku among them. */
  creatures: readonly Listed[];
  /**
   * What went wrong the last time asking the post office for something
   * went wrong, and the real time it did. It is kept until asking next
   * goes right.
   */
  trouble: MailSeen["trouble"];
}

export const NO_MAIL: MailState = {
  after: 0,
  askedAt: 0,
  creatures: [],
  trouble: null,
};

const REAL_MINUTE_MS = 60_000;

/** How often the post office is asked what has been written to Pikku. */
export const MAIL_EVERY_MS = 15 * REAL_MINUTE_MS;

/**
 * How many letters are looked at in a real day, from everyone together.
 * Each look costs a little, and this is the most a day of post can cost.
 */
export const LETTERS_READ_PER_DAY = 30;

/** How many letters from one creature are looked at in a real day. */
export const LETTERS_PER_WRITER = 6;

/**
 * How many letters are held at once that Pikku has not collected. Any more
 * stay at the post office until there is room.
 */
export const LETTERS_HELD = 12;

/** How long a letter Pikku has read is named as not yet answered. */
export const LETTER_WAITS_MS = 3 * REAL_DAY_MS;

/** How many times a letter is looked at before it counts as lost. */
export const LETTER_ATTEMPTS = 2;

/** How long a letter that could not be looked at is left before the next try. */
export const LETTER_RETRY_MS = 10 * REAL_MINUTE_MS;

/** How long a letter is kept once it is done with, in real days. */
export const LETTERS_KEPT_DAYS = 30;

/** What the post is set up with, as the settings give it. */
export interface MailSettings {
  /** Where the post office is, such as `https://mail.pikku.world`. */
  office: string;
  /** The domain Pikku is on its roster as. */
  domain: string;
  /** The private half of Pikku's key, as text. */
  key: string;
}

/** The names a machine gives itself, where a post office may be plain HTTP. */
const LOCAL = /^(?:localhost|127\.0\.0\.1|.+\.localhost)$/u;

/** A post office's address as it is used: its origin, if it is one to use. */
const officeAt = (address: string): string | null => {
  if (!URL.canParse(address)) {
    return null;
  }

  const url = new URL(address);

  const safe =
    url.protocol === "https:" ||
    (url.protocol === "http:" && LOCAL.test(url.hostname));

  const bare =
    url.pathname === "/" &&
    url.search === "" &&
    url.hash === "" &&
    url.username === "" &&
    url.password === "";

  return safe && bare ? url.origin : null;
};

/**
 * The settings for the post, if all of them are there and each is what it
 * should be: where the post office is, over HTTPS and with nothing after
 * its name, the domain Pikku is on its roster as, and Pikku's key. With any
 * of them missing there is no post, and nothing ever asks for any.
 */
export const readMailSettings = (
  office: string | undefined,
  domain: string | undefined,
  key: string | undefined
): MailSettings | null => {
  const at = officeAt(office ?? "");
  const name = (domain ?? "").trim().toLowerCase();

  return at !== null && isDomain(name) && key
    ? { domain: name, key, office: at }
    : null;
};

/**
 * What a creature is called, as Pikku is told it: the name the roster
 * gives, with nothing in it that could end the sentence it is told in. One
 * with no name to speak of goes by its domain.
 */
export const nameOf = ({ domain, name }: Listed): string => {
  const tidy = tidyName(name);

  return tidy === NO_NAME ? domain : tidy;
};

const sameName = (one: string, other: string): boolean =>
  tidyName(one).toLowerCase() === tidyName(other).toLowerCase();

/** Everyone on the roster but Pikku: who there is to write to. */
export const othersOn = (
  creatures: readonly Listed[],
  me: string
): readonly Listed[] => creatures.filter(({ domain }) => domain !== me);

/** Whether the post office has Pikku on its roster. */
export const isListed = (creatures: readonly Listed[], me: string): boolean =>
  creatures.some(({ domain }) => domain === me);

/**
 * The creature Pikku means by a name: one of the others on the roster, by
 * the name Pikku is told it under, whatever its capitals, or by its domain.
 * Null if there is nobody of that name.
 */
export const findCreature = (
  to: string,
  creatures: readonly Listed[],
  me: string
): Listed | null =>
  othersOn(creatures, me).find(
    (creature) =>
      sameName(nameOf(creature), to) ||
      creature.domain === to.trim().toLowerCase()
  ) ?? null;

/**
 * Why a letter written to Pikku was not taken in, or was let go:
 *
 * - `misdirected`: it is not to Pikku.
 * - `stranger`: it is from nobody on the roster, or from Pikku itself.
 * - `empty`: there was nothing in it once it was tidied.
 * - `crowded`: its writer has had their share for the day.
 * - `unfit`, `food`, `gone`: what the checks and the judge made of it.
 * - `lost`: it could not be looked at.
 */
export type Dropped =
  | "misdirected"
  | "stranger"
  | "empty"
  | "crowded"
  | "unfit"
  | "food"
  | "gone"
  | "lost";

/** A letter that is taken in to be looked at, or why it is not. */
export type Sifted =
  | { take: false; why: Dropped }
  | { take: true; domain: string; name: string; text: string };

/** A web address, which no letter should have got to the post with. */
const ADDRESS_IN_TEXT = /\b(?:https?:\/\/|www\.)\S+/giu;

/**
 * What a letter says, on one line, without any address in it or anything
 * that reads as a key or the number of an account, and with no mark that
 * could end the ones it is quoted in.
 */
const wordsOf = (body: string): string =>
  tidyWords(withoutCodes(body.replaceAll(ADDRESS_IN_TEXT, " ")));

/**
 * Decides whether a letter the post office hands over is one to look at,
 * and tidies it if it is. Only a letter to Pikku from another creature on
 * the roster is taken, whatever the post office says of it.
 */
export const sift = (
  letter: Letter,
  creatures: readonly Listed[],
  me: string
): Sifted => {
  if (letter.to !== me) {
    return { take: false, why: "misdirected" };
  }

  const writer = othersOn(creatures, me).find(
    ({ domain }) => domain === letter.from
  );

  if (writer === undefined) {
    return { take: false, why: "stranger" };
  }

  const text = wordsOf(letter.body);

  return text === ""
    ? { take: false, why: "empty" }
    : {
        domain: writer.domain,
        name: nameOf(writer),
        take: true,
        text: clip(text, LETTER_MAX_LENGTH),
      };
};

/**
 * A letter of Pikku's as the post office will take it: set out by the post
 * office's own rules. Null if it would be turned away there, which the
 * world's rules should never let happen.
 */
export const setOutLetter = (text: string): string | null => {
  const written = setOut(text);

  return written.ok ? written.body : null;
};

/** Where anyone can read what Pikku and another creature have written. */
export const threadLink = (office: string, me: string, other: string): string =>
  `${office}/between/${pairOf(me, other).join("/")}`;

/** A letter to Pikku, as it is told once Pikku has collected it. */
export interface Collected {
  name: string;
  text: string;
  /** Where the thread it is part of can be read. */
  link: string;
  /** The last thing Pikku wrote to whoever wrote it, if there was one. */
  before: { text: string; at: number } | null;
}

/**
 * A letter Pikku has collected, as Pikku and viewers are told of it. What
 * Pikku last wrote to its writer is told to Pikku and to nobody else: a
 * session is thrown away each morning, and a thread is one conversation.
 */
export const newsOfLetter = (letter: Collected, at: number): WorldEvent => ({
  aside:
    letter.before === null
      ? `Pikku has not written to ${letter.name} before.`
      : `Pikku last wrote to ${letter.name} ${whenOf(letter.before.at, at)}, and said: “${tidyWords(letter.before.text)}”`,
  at,
  kind: "letter",
  link: letter.link,
  // Tidied again by the rules of today, as a note is when it is told.
  text: `Pikku found a letter from ${letter.name} in the letterbox. It says: “${tidyWords(letter.text)}”`,
});

/** A letter Pikku wrote, and what became of it. */
export interface Posted {
  name: string;
  text: string;
  /** Where the thread it is part of can be read. */
  link: string;
  /** Whether the post office took it, as far as is known. */
  sent: boolean;
}

/** What Pikku is told, and viewers are shown, when a letter has gone or not. */
export const newsOfPosted = (posted: Posted, at: number): WorldEvent =>
  posted.sent
    ? {
        at,
        kind: "mailed",
        link: posted.link,
        // On one line, between marks it cannot hold, as it is told.
        text: `Pikku posted a letter to ${posted.name}: “${tidyWords(posted.text)}”`,
      }
    : {
        at,
        kind: "mailed",
        text: `The Post Office could not send Pikku's letter to ${posted.name}.`,
      };
