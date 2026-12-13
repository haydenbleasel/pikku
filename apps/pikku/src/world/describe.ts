import type { Activity, ActivityKind } from "./activities.ts";
import { animalsAt } from "./animals.ts";
import { DAY_MS, describeSpan } from "./clock.ts";
import type { DayPhase } from "./clock.ts";
import { LANDMARKS } from "./landmarks.ts";
import type { Place } from "./map.ts";
import { PLACES } from "./map.ts";
import { sightOf } from "./sights.ts";
import { lookAbout, lookAround } from "./surroundings.ts";
import type { Weather } from "./weather.ts";

/** Plain-English descriptions of what Pikku is doing, for people watching. */

/** Says it of a place, and of the animals that live there if it is of them. */
type Telling<T> = (place: string, animals: string) => T;

const DOING: Readonly<Record<ActivityKind, Telling<string>>> = {
  browsing: (place) => `Looking something up on the old computer at ${place}`,
  drink: (place) => `Having a drink at ${place}`,
  eat: (place) => `Having a feed at ${place}`,
  gaze: (place) => `Taking in the view from ${place}`,
  greet: (place) => `Watching the ferry come in at ${place}`,
  idle: (place) => `Pottering about at ${place}`,
  inspecting: (place) => `Having a good look around ${place}`,
  listen: (place) => `Listening to the radio at ${place}`,
  making: (place) => `Making something at the workbench in ${place}`,
  nap: (place) => `Having a nap in ${place}`,
  paddle: (place) => `Paddling in the shallows at ${place}`,
  posting: (place) => `Writing something on the phone at ${place}`,
  sleeping: (place) => `Fast asleep in ${place}`,
  sort: (place) => `Sorting the post at ${place}`,
  tinker: (place) => `Tinkering in ${place}`,
  thinking: (place) => `Sitting and thinking at ${place}`,
  waiting: (place) => `Sitting quietly at ${place}`,
  walking: (place) => `Walking to ${place}`,
  wandering: (place) => `Having a wander round ${place}`,
  watching: (place, animals) => `Watching the ${animals} at ${place}`,
  writing: (place) => `Writing a letter at ${place}`,
};

const DID: Readonly<Record<ActivityKind, Telling<string | null>>> = {
  browsing: (place) => `Pikku got up from the old computer at ${place}.`,
  drink: (place) => `Pikku had a long drink at ${place}.`,
  eat: (place) => `Pikku had a feed at ${place}.`,
  gaze: (place) => `Pikku took in the view from ${place}.`,
  greet: (place) => `Pikku watched the ferry come in at ${place}.`,
  idle: () => null,
  inspecting: (place) => `Pikku had a good look around ${place}.`,
  listen: (place) => `Pikku listened to the radio at ${place}.`,
  making: (place) => `Pikku put the tools down at the workbench in ${place}.`,
  nap: (place) => `Pikku had a nap in ${place}.`,
  paddle: (place) => `Pikku paddled in the shallows at ${place}.`,
  posting: (place) => `Pikku put the phone away at ${place}.`,
  sleeping: () => "Pikku woke up.",
  sort: (place) => `Pikku sorted the post at ${place}.`,
  tinker: (place) => `Pikku tinkered in ${place}.`,
  thinking: (place) => `Pikku sat and had a long think at ${place}.`,
  waiting: () => null,
  walking: (place) => `Pikku reached ${place}.`,
  wandering: (place) => `Pikku had a wander round ${place}.`,
  watching: (place, animals) => `Pikku sat with the ${animals} at ${place}.`,
  writing: (place) => `Pikku finished a letter at ${place}.`,
};

/** The place an activity is about: where it happens, or where a walk ends. */
export const placeOf = (activity: Activity): Place =>
  PLACES[activity.route?.at(-1) ?? activity.placeId];

/**
 * The name of where an activity is about: the landmark, for one out at a
 * landmark or walking out to one, and otherwise the place.
 */
const placeName = (activity: Activity): string =>
  activity.landmark === undefined
    ? placeOf(activity).name
    : LANDMARKS[activity.landmark].name;

/** A word for the animals where an activity is, if it should need one. */
const animalsNear = (activity: Activity): string =>
  animalsAt(activity.placeId) ?? "animals";

/**
 * What Pikku is doing right now, such as "Walking to the Lookout". A walk
 * that is about to come across somewhere new does not say where it ends.
 */
export const describeDoing = (activity: Activity): string =>
  activity.finding
    ? `Wandering off the track from ${PLACES[activity.placeId].name}`
    : DOING[activity.kind](placeName(activity), animalsNear(activity));

/**
 * A sleep that is to last longer than this has no morning anyone can name:
 * Pikku is being kept in bed until someone lets Pikku up. A sleep is
 * half an hour, and the longest rest for want of money is far shorter than
 * this too: it ends at the first waking after the next day of spending
 * begins.
 */
const LONGEST_SLEEP_MS = 2 * DAY_MS;

/**
 * How long until a sleeping Pikku wakes, for people watching, such as "Wakes
 * in 3 hours". The wait is the watcher's own, which is shorter than the
 * island's where the island's clock runs fast. Null if Pikku is not asleep,
 * or is being kept in bed with no morning set.
 */
export const describeWaking = (
  activity: Activity,
  at: number,
  clockScale = 1
): string | null => {
  if (activity.kind !== "sleeping" || activity.endsAt === null) {
    return null;
  }

  const left = activity.endsAt - at;

  if (left <= 0 || left > LONGEST_SLEEP_MS) {
    return null;
  }

  return `Wakes in ${describeSpan(left / clockScale)}`;
};

/** What Pikku just finished, or null if it isn't worth a mention. */
export const describeDone = (activity: Activity): string | null =>
  activity.finding
    ? `Pikku wandered off the track from ${PLACES[activity.placeId].name} and came across ${placeName(activity)}.`
    : DID[activity.kind](placeName(activity), animalsNear(activity));

/**
 * What only Pikku saw of a thing just finished: what the animals were up to
 * while Pikku sat with them, what there was to see on having a look round
 * or a wander, or what it was that Pikku came across. It is for Pikku to
 * think about and is no part of what is written down, where a few lines
 * would be read over and over.
 */
export const describeSeen = (
  activity: Activity,
  seed: number
): string | null => {
  if (activity.kind === "inspecting") {
    return lookAround(activity, activity.startedAt, seed);
  }

  if (activity.kind === "wandering") {
    return lookAbout(activity.placeId, activity.startedAt, seed);
  }

  if (activity.finding && activity.landmark !== undefined) {
    return LANDMARKS[activity.landmark].blurb;
  }

  return activity.kind === "watching"
    ? sightOf(activity.placeId, activity.startedAt, seed)
    : null;
};

/** A word for each stretch of a feeling, with the lowest value it covers. */
type Scale = readonly (readonly [number, string])[];

const MOOD_WORDS: Scale = [
  [0.75, "Delighted"],
  [0.45, "Cheerful"],
  [0.15, "Content"],
  [-0.15, "A bit flat"],
  [-0.5, "Glum"],
];

const ENERGY_WORDS: Scale = [
  [0.6, "Full of beans"],
  [0.25, "Lively"],
  [-0.15, "Steady"],
  [-0.5, "Tired"],
];

const wordFor = (value: number, scale: Scale, lowest: string): string =>
  scale.find(([from]) => value >= from)?.[1] ?? lowest;

/** A word for a mood from -1 to 1, such as "Cheerful". */
export const describeMood = (mood: number): string =>
  wordFor(mood, MOOD_WORDS, "Miserable");

/** A word for an energy from -1 to 1, such as "Lively". */
export const describeEnergy = (energy: number): string =>
  wordFor(energy, ENERGY_WORDS, "Worn out");

const WEATHER_WORDS: Readonly<Record<Weather, string>> = {
  breezy: "Breezy",
  clear: "Clear",
  hot: "Hot",
  rain: "Rainy",
};

/** A word for the weather, such as "Breezy". */
export const describeWeather = (weather: Weather): string =>
  WEATHER_WORDS[weather];

/** The weather and the time of day together, such as "Breezy afternoon". */
export const describeSky = (weather: Weather, phase: DayPhase): string =>
  `${WEATHER_WORDS[weather]} ${phase}`;
