import type { GiftOnMap } from "../../world/gifts.ts";
import { LETTERBOX_PLACE, waitingIn } from "../../world/gifts.ts";
import { PLACES, PLACE_IDS } from "../../world/map.ts";

/** So many of a thing, in words: "1 gift", or "3 letters". */
const counted = (count: number, one: string): string =>
  count === 1 ? `1 ${one}` : `${count} ${one}s`;

/**
 * What is in the letterbox, in words, for anyone who cannot see it: the
 * gifts visitors have left, and the letters other creatures have sent.
 */
export const describeLetterbox = (gifts: number, letters = 0): string => {
  const inside = [
    ...(gifts > 0 ? [counted(gifts, "gift")] : []),
    ...(letters > 0 ? [counted(letters, "letter")] : []),
  ];

  const waiting = inside.length > 0 ? inside.join(" and ") : "nothing";

  return `The letterbox at ${PLACES[LETTERBOX_PLACE].name}: ${waiting} waiting for Pikku to look in`;
};

/** What Pikku kept at a place, in words, for anyone who cannot see it. */
export const describeMarks = (place: string, kept: number): string =>
  `${place}: ${kept} that Pikku kept`;

/**
 * What has been left on the island: a line for the letterbox if there is
 * anything in it, a visitor's gift or another creature's letter, then one
 * for each place with something Pikku kept.
 */
export const describeGifts = (
  gifts: readonly GiftOnMap[],
  letters = 0
): string[] => {
  const waiting = waitingIn(gifts);

  const kept = PLACE_IDS.map((id) => ({
    count: gifts.filter((gift) => gift.state === "kept" && gift.place === id)
      .length,
    id,
  })).filter((place) => place.count > 0);

  return [
    ...(waiting + letters > 0 ? [describeLetterbox(waiting, letters)] : []),
    ...kept.map((place) => describeMarks(PLACES[place.id].name, place.count)),
  ];
};
