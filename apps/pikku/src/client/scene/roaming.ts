import type { AnimalKind } from "../../world/animals.ts";
import { animalsAt } from "../../world/animals.ts";
import type { PlaceId, Point } from "../../world/map.ts";
import { PLACE_IDS } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import { METRES_PER_UNIT } from "./island.ts";
import { HAUNTS } from "./layout.ts";
import { TAU, mix, smoothstep, turnBetween } from "./maths.ts";

/**
 * How the animals get about their haunts. Nothing about them is kept from
 * one moment to the next: where each one is, and which way it faces, is
 * worked out from the time alone. Each sits a while on a spot, moves to
 * another not far off, and sits again.
 */

/**
 * The animals that get about on the land. The fish never sit, and how they
 * swim is worked out in `schools`.
 */
export type Roamer = Exclude<AnimalKind, "fish">;

/** How one kind of animal gets about. Lengths are in metres. */
interface Habit {
  /** How long it is from one move to the next, shortest and longest. */
  every: readonly [number, number];
  /** How far from its own spot it strays. */
  strays: number;
  /** How long a hop is, how high it goes and how many seconds it takes. */
  hop: readonly [length: number, height: number, seconds: number];
  /** How far a move must be before it takes to the air for it, if it can. */
  fliesFrom: number | null;
}

const HABITS: Readonly<Record<Roamer, Habit>> = {
  birds: {
    every: [2.6, 6],
    fliesFrom: 0.7,
    hop: [0.16, 0.07, 0.2],
    strays: 0.95,
  },
  frogs: {
    every: [6, 13],
    fliesFrom: null,
    hop: [0.5, 0.2, 0.42],
    strays: 0.55,
  },
  rabbits: {
    every: [5, 11],
    fliesFrom: null,
    hop: [0.4, 0.13, 0.32],
    strays: 1.1,
  },
};

/** How near two of a kind may sit to each other, in metres. */
const ROOM: Readonly<Record<Roamer, number>> = {
  birds: 0.34,
  frogs: 0.42,
  rabbits: 0.6,
};

/** How many animals there are at each haunt. */
const HOW_MANY: Readonly<Partial<Record<PlaceId, number>>> = {
  cafe: 5,
  hollow: 3,
  lookout: 4,
  patch: 4,
  shed: 3,
  soak: 4,
};

export interface Animal {
  kind: Roamer;
  /** The place it lives beside. */
  place: PlaceId;
  /** The spot it keeps coming back to, on the map. */
  home: Point;
  /** How far from that spot it strays, in map units. */
  strays: number;
  /** How long it is from one of its moves to the next, in seconds. */
  every: number;
  /** How far into that it is when the clock starts, from 0 to 1. */
  offset: number;
  /** How big it is beside others of its kind. */
  size: number;
  seed: number;
}

/** Spreads points evenly over a round patch, as seeds are in a flower head. */
const GOLDEN_TURN = Math.PI * (3 - Math.sqrt(5));

/** The share of a haunt that one animal may have to itself, at most. */
const OWN_SHARE = 0.55;

const animalsIn = (place: PlaceId): Animal[] => {
  const haunt = HAUNTS[place];
  const kind = animalsAt(place);

  if (!haunt || kind === null || kind === "fish") {
    return [];
  }

  const habit = HABITS[kind];

  const strays = Math.min(
    habit.strays / METRES_PER_UNIT,
    haunt.reach * OWN_SHARE
  );

  const count = HOW_MANY[place] ?? 3;
  const base = PLACE_IDS.indexOf(place) * 100;

  return Array.from({ length: count }, (_, index): Animal => {
    const seed = base + index + 1;
    const round = index * GOLDEN_TURN + hashUnit(seed, 1) * 0.6;
    const out = (haunt.reach - strays) * Math.sqrt((index + 0.5) / count);

    return {
      every: mix(habit.every[0], habit.every[1], hashUnit(seed, 2)),
      home: {
        x: haunt.at.x + Math.cos(round) * out,
        y: haunt.at.y + Math.sin(round) * out,
      },
      kind,
      offset: hashUnit(seed, 3),
      place,
      seed,
      size: mix(0.88, 1.12, hashUnit(seed, 4)),
      strays,
    };
  });
};

/** Every animal on the island. */
export const ANIMALS: readonly Animal[] = PLACE_IDS.flatMap(animalsIn);

export interface Whereabouts {
  /** Where it is, on the map. */
  at: Point;
  /** How far off the ground it is, in metres. */
  lift: number;
  /** The way it faces, as an angle on the map: 0 is east, and it turns south. */
  heading: number;
  /** How far through a hop it is, from 0 to 1. It is 0 while sitting. */
  hop: number;
  /** Whether it is in the air on its wings. */
  flying: boolean;
  /** How long it has sat where it is, in seconds. It is 0 while moving. */
  sat: number;
  /** How long it is until it moves again, in seconds. */
  left: number;
  /** Which of its sits this is. Each move begins a new one. */
  sit: number;
}

/** The spot an animal sits on for one of its sits. */
const spotFor = (animal: Animal, sit: number): Point => {
  const round = hashUnit(animal.seed * 31 + 7, sit) * TAU;
  const out = Math.sqrt(hashUnit(animal.seed * 31 + 8, sit)) * animal.strays;

  return {
    x: animal.home.x + Math.cos(round) * out,
    y: animal.home.y + Math.sin(round) * out,
  };
};

/** How long a flight takes, and how high it goes, for how far it is. */
const FLIGHT_SECONDS = [0.55, 0.4] as const;
const FLIGHT_HEIGHT = [0.3, 0.3] as const;

/** How long an animal takes to turn to face the way it is about to go. */
const TURN_SECONDS = 0.28;

interface Move {
  /** How far along it is, from 0 to 1, and how high. */
  along: number;
  lift: number;
  hop: number;
  flying: boolean;
  /** How many seconds the whole move takes. */
  takes: number;
}

/** How a move of so many metres has got on after so many seconds. */
const moveOf = (habit: Habit, metres: number, into: number): Move => {
  if (habit.fliesFrom !== null && metres > habit.fliesFrom) {
    const takes = FLIGHT_SECONDS[0] + metres * FLIGHT_SECONDS[1];
    const share = Math.min(1, into / takes);

    return {
      along: smoothstep(share),
      flying: share < 1,
      hop: 0,
      lift:
        (FLIGHT_HEIGHT[0] + metres * FLIGHT_HEIGHT[1]) *
        Math.sin(share * Math.PI),
      takes,
    };
  }

  const [length, height, seconds] = habit.hop;
  const hops = Math.max(1, Math.round(metres / length));
  const takes = hops * seconds;
  const done = Math.min(hops, into / seconds);
  const whole = Math.min(hops - 1, Math.floor(done));
  const within = done >= hops ? 0 : done - whole;

  return {
    along: done >= hops ? 1 : (whole + smoothstep(within)) / hops,
    flying: false,
    hop: within,
    lift: height * 4 * within * (1 - within),
    takes,
  };
};

const headingBetween = (from: Point, to: Point): number =>
  Math.atan2(to.y - from.y, to.x - from.x);

/**
 * Where an animal is at a moment. `settled` is how far it has gone to
 * ground for the night, from 0 to 1: settled, it is on its own spot and
 * stays there.
 */
export const whereabouts = (
  animal: Animal,
  seconds: number,
  settled = 0
): Whereabouts => {
  const habit = HABITS[animal.kind];
  const clock = seconds / animal.every + animal.offset;
  const sit = Math.floor(clock);
  const into = (clock - sit) * animal.every;
  const before = spotFor(animal, sit - 2);
  const from = spotFor(animal, sit - 1);
  const to = spotFor(animal, sit);
  const metres = Math.hypot(to.x - from.x, to.y - from.y) * METRES_PER_UNIT;
  const move = moveOf(habit, metres, into);
  const moving = into < move.takes;
  const awake = 1 - settled;

  const was = headingBetween(before, from);
  const turned = smoothstep(into / TURN_SECONDS);

  return {
    at: {
      x: mix(mix(from.x, to.x, move.along), animal.home.x, settled),
      y: mix(mix(from.y, to.y, move.along), animal.home.y, settled),
    },
    flying: move.flying && settled < 0.5,
    heading: was + turnBetween(was, headingBetween(from, to)) * turned,
    hop: move.hop * awake,
    left: animal.every - into,
    lift: move.lift * awake,
    sat: moving ? 0 : into - move.takes,
    sit,
  };
};

/** How long an animal takes to shuffle aside for another, in seconds. */
const SHUFFLE_SECONDS = 0.6;

/**
 * How much an animal minds another being on its spot: not at all while it
 * is on the move, and wholly once it has sat a moment. One that is on the
 * move goes straight over the others, and is never knocked off its way.
 */
const mindsOf = (where: Whereabouts, settled: number): number =>
  mix(
    where.sat <= 0
      ? 0
      : smoothstep(where.sat / SHUFFLE_SECONDS) *
          smoothstep(where.left / SHUFFLE_SECONDS),
    1,
    settled
  );

/** Moves two animals apart if they are sitting on top of each other. */
const makeRoom = (
  one: Whereabouts,
  other: Whereabouts,
  least: number,
  minds: number
): void => {
  const dx = other.at.x - one.at.x;
  const dy = other.at.y - one.at.y;
  const apart = Math.hypot(dx, dy);

  if (apart >= least || apart < 1e-6) {
    return;
  }

  const shift = ((least - apart) / 2) * minds;
  one.at.x -= (dx / apart) * shift;
  one.at.y -= (dy / apart) * shift;
  other.at.x += (dx / apart) * shift;
  other.at.y += (dy / apart) * shift;
};

/**
 * Where every animal is at a moment, in the order of `ANIMALS`, with room
 * made between any two that have sat down on top of each other. `settled`
 * says how far each kind has gone to ground for the night.
 */
export const roam = (
  seconds: number,
  settled: (kind: Roamer) => number
): Whereabouts[] => {
  const found = ANIMALS.map((animal) =>
    whereabouts(animal, seconds, settled(animal.kind))
  );

  const minds = found.map((where, index) =>
    mindsOf(where, settled(ANIMALS[index]?.kind ?? "frogs"))
  );

  for (const [index, animal] of ANIMALS.entries()) {
    const least = ROOM[animal.kind] / METRES_PER_UNIT;

    for (let next = index + 1; next < ANIMALS.length; next += 1) {
      const one = found[index];
      const other = found[next];

      if (one && other && ANIMALS[next]?.place === animal.place) {
        makeRoom(one, other, least, (minds[index] ?? 0) * (minds[next] ?? 0));
      }
    }
  }

  return found;
};
