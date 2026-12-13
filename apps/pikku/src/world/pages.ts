import type { GiftFate, GiftKind } from "./gifts.ts";
import type { PlaceId } from "./map.ts";
import type { WorldEventKind } from "./world.ts";

/**
 * What the pages beside the map are sent: the diary, what Pikku remembers,
 * what Pikku has made, who Pikku is, and what visitors have left. Each is
 * asked for when its page is opened.
 */

/**
 * Something a thought had Pikku start on: a thing to look up on the old
 * computer, or a thing to make at the workbench.
 */
export interface Errand {
  kind: "browse" | "make";
  /** What it was, in Pikku's own words. */
  words: string;
}

/** One line of a day: a thought of Pikku's, or something that happened. */
export interface DiaryEntry {
  at: number;
  kind: "thought" | WorldEventKind;
  text: string;
  /** Where Pikku was when Pikku thought it. Null for something that happened. */
  place: string | null;
  /** How Pikku felt then, from -1 to 1. Null for something that happened. */
  mood: number | null;
  /**
   * The page it is about: the one read, for something Pikku read on the web,
   * and the gallery, for something Pikku made.
   */
  link: string | null;
  /**
   * What the thought had Pikku sit down to look up, or set to work on. Null
   * for a thought that led to neither, and for something that happened.
   */
  errand: Errand | null;
}

export interface DiaryPage {
  /** The day of Pikku's life these lines are from. */
  day: number;
  /** The day it is now. */
  today: number;
  /** Oldest first. */
  entries: DiaryEntry[];
}

/** A line Pikku has added to who Pikku is, or to what Pikku knows. */
export interface NoteView {
  text: string;
  /** The day Pikku added it. */
  madeOn: number;
}

/** A question Pikku has asked and not settled, and how far along it is. */
export interface WonderView {
  /** The question, as Pikku asked it. */
  text: string;
  /**
   * Asked once, come back to on another day, or come to with a view that is
   * being tried against the days.
   */
  stage: "passing" | "carried" | "leaning";
  /** What Pikku thinks about it so far, once Pikku thinks anything. */
  view: string | null;
  /** The day Pikku first asked it. */
  askedOn: number;
}

/** Something Pikku has come to think, and the question it began as. */
export interface SettledView {
  text: string;
  about: string;
  /** The day Pikku came to think so. */
  heldSince: number;
}

/** Something Pikku has been curious about. */
export interface CuriousView {
  /** A word or two. */
  subject: string;
  /** Whether it is one Pikku keeps coming back to. */
  lasting: boolean;
}

export interface BrainPage {
  /** The persona Pikku began with, which never changes. */
  persona: string;
  /** What Pikku has been curious about, the keenest today first. */
  curious: CuriousView[];
  /** How Pikku has changed since. */
  traits: NoteView[];
  /** What Pikku has worked out. */
  skills: NoteView[];
  /** What Pikku wonders about, the ones furthest along first. */
  wonders: WonderView[];
  /** What Pikku has come to think. */
  views: SettledView[];
}

export interface MemoryView {
  id: string;
  /** A recent memory, which fades in days, or a lasting one. */
  tier: "short" | "long";
  text: string;
  /** How firmly it is held today, from 0 to 1. */
  strength: number;
  madeOn: number;
  /** On how many days it has come to mind. */
  recalls: number;
}

export interface MemoriesPage {
  today: number;
  /** How many memories of each kind there is room for. */
  slots: { short: number; long: number };
  /** Firmest first. */
  memories: MemoryView[];
}

/** Something a visitor left that Pikku kept, as anyone may see it. */
export interface KeptGift {
  id: string;
  /** The name the visitor goes by. */
  from: string;
  kind: GiftKind;
  /** What a note says. Null for a picture. */
  note: string | null;
  /** What a picture shows, in a line. Null for a note. */
  caption: string | null;
  /** Where Pikku found it. */
  place: PlaceId;
  /** The day of Pikku's life it was found on. */
  day: number;
  at: number;
}

export interface GiftsPage {
  /** Whether anything can be left at the moment. */
  open: boolean;
  /** The public key for the check that a visitor is a person, when open. */
  siteKey: string | null;
  /** How many gifts are in the letterbox, for Pikku to take out. */
  waiting: number;
  /** Newest first. */
  kept: KeptGift[];
}

/** One of a visitor's own gifts, as only that visitor is shown it. */
export interface OwnGift {
  id: string;
  kind: GiftKind;
  /**
   * Where the letterbox stands. Null for one that was turned away at the
   * door.
   */
  place: PlaceId | null;
  /** When it was left, in real time. */
  leftAt: number;
  /** What became of it, once Pikku has come across it. Null until then. */
  fate: GiftFate | null;
}

export interface OwnGiftsPage {
  /** Newest first. */
  gifts: OwnGift[];
  /** How many more things this visitor may leave today. */
  left: number;
}

/**
 * Why something could not be left: gifts are closed, the visitor has left
 * all they may today, the island has all it can hold, there was nothing in
 * it, the picture could not be used, it did not pass the check for what is
 * fit, or the check that the visitor is a person did not pass.
 */
export type GiftRefusal =
  | "closed"
  | "limit"
  | "full"
  | "empty"
  | "picture"
  | "unfit"
  | "person";

export type GiftAnswer =
  | { ok: true; gift: OwnGift }
  | { ok: false; why: GiftRefusal };

/** One thing Pikku made at the workbench, as it is shown to anyone. */
export interface MadeThing {
  id: number;
  /** What Pikku called it. */
  title: string;
  /** One line saying what its picture shows. */
  shows: string;
  /** What Pikku set out to make, in Pikku's own words. */
  what: string;
  /** How big its picture is, in pixels. */
  width: number;
  height: number;
  /** The world time it was finished. */
  at: number;
  day: number;
}

export interface GalleryPage {
  /** The latest things Pikku made, newest first. */
  things: MadeThing[];
  /** How many things Pikku has made in all, which may be more than those. */
  total: number;
}
