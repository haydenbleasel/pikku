import type { GiftFate, GiftKind } from "../../world/gifts.ts";
import { NOTE_MAX_LENGTH } from "../../world/gifts.ts";
import { PLACES } from "../../world/map.ts";
import type { GiftRefusal, KeptGift, OwnGift } from "../../world/pages.ts";

/** What a visitor is told when something cannot be left, and why. */
export const REFUSALS: Readonly<Record<GiftRefusal, string>> = {
  closed: "Pikku is not taking gifts at the moment.",
  empty: `A note needs something in it, and no more than ${NOTE_MAX_LENGTH} characters.`,
  full: "The letterbox is full until Pikku has been through it. Try again later.",
  limit: "Nothing more can be left from here for now. Try again in a day.",
  person: "The check that you are a person did not pass. Try again.",
  picture: "That picture could not be used. Try another one.",
  unfit: "That is not something that can be left on the island.",
};

/** How much more a note has room for, in a few words. */
export const describeRoom = (left: number): string =>
  left === 1 ? "1 character left" : `${left} characters left`;

/**
 * What stands in place of a visitor's own gifts when there are none to
 * list: that there are none, only once the island has said so.
 */
export const NOTHING_OWN = {
  failed: "What you have left could not be looked up just now.",
  loading: "Looking\u2026",
  missing: "What you have left could not be looked up just now.",
  ready: "You have not left anything yet.",
} as const;

/** What a visitor is told once something of theirs is in the letterbox. */
export const describeArrival = ({ kind, place }: OwnGift): string => {
  const where = place === null ? "the island" : PLACES[place].name;

  return `Your ${kind} is in the letterbox at ${where}. Pikku looks in when Pikku is next there and awake.`;
};

const FATES: Readonly<Record<GiftFate, string>> = {
  food: "It went back on the ferry. Notes and pictures only, never food.",
  gone: "Pikku had a look and let it go.",
  kept: "Pikku kept it.",
  lost: "The wind took it before Pikku could look.",
  unfit: "It could not be left on the island.",
};

export const nameOfKind = (kind: GiftKind): string =>
  kind === "note" ? "A note" : "A picture";

/** What has become of one of a visitor's own gifts, in a line. */
export const describeOwn = (gift: OwnGift): string => {
  if (gift.fate !== null || gift.place === null) {
    return FATES[gift.fate ?? "unfit"];
  }

  return `It went into the letterbox at ${PLACES[gift.place].name}. Pikku has not looked at it yet.`;
};

/** Who left something Pikku kept, and where Pikku found it. */
export const describeKept = (gift: KeptGift): string =>
  `From ${gift.from}, found at ${PLACES[gift.place].name}`;

/** How many more things a visitor may leave today, in a few words. */
export const describeLeft = (left: number): string => {
  if (left === 0) {
    return "No more today";
  }

  return left === 1 ? "One more today" : `${left} more today`;
};

/** How many gifts are in the letterbox, in a sentence. */
export const describeWaiting = (waiting: number): string => {
  if (waiting === 0) {
    return "The letterbox is empty just now.";
  }

  return waiting === 1
    ? "One gift is in the letterbox, waiting for Pikku to look in."
    : `${waiting} gifts are in the letterbox, waiting for Pikku to look in.`;
};
