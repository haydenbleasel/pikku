import type { GiftKind, GiftOnMap } from "../../world/gifts.ts";
import { hashUnit } from "../../world/random.ts";
import type { Ground } from "./ground.ts";
import { toGround } from "./island.ts";
import { beam, box, boxOutline } from "./kit.ts";
import type { Form, Outline } from "./kit.ts";
import { GIFTS_AT } from "./layout.ts";
import { TAU } from "./maths.ts";
import { PAPER, STONE_PALE, TERRACOTTA, TIMBER, blend } from "./palette.ts";
import { overlapping, restingOn } from "./paving.ts";
import type { Rest } from "./paving.ts";

/**
 * What Pikku kept of what visitors left: a note in its envelope, or a
 * picture in its frame, set down near the place it was found at.
 */

/** How many of the things Pikku kept at one place are drawn, in rows of three. */
export const DRAWN_PER_PLACE = 6;
const IN_A_ROW = 3;

/** How far apart they lie along a row, and the rows from one another, on the map. */
const ALONG = 2.6;
const STAGGER = 2.2;
const ROW = 3.4;

/** A kept thing has been out in the weather, and has paled towards the stone. */
const PALED = 0.45;
const PAPER_KEPT = blend(PAPER, STONE_PALE, PALED);
const TRIM_KEPT = blend(TERRACOTTA, STONE_PALE, PALED);
const TIMBER_KEPT = blend(TIMBER, STONE_PALE, PALED);

/** An envelope lying flat, and the frame of a picture standing up, in metres. */
const NOTE = { deep: 0.25, thick: 0.035, wide: 0.36 };
const FRAME = { deep: 0.04, tall: 0.34, wide: 0.4 };

/**
 * The patch of ground a kept thing is found a spot for, whichever it is: as
 * wide as a frame and as deep as an envelope.
 */
const PATCH = [FRAME.wide, NOTE.deep] as const;

/** How much room is left between one kept thing and the next, in metres. */
const ROOM = 0.06;

/**
 * How far a kept thing is moved off its spot to lie level, in metres: by so
 * much at a time, so many times, each time to every side.
 */
const NUDGE = 0.08;
const NUDGES = 3;
const SIDES = 8;

/** It lies level where what is under it is no more uneven than this, in metres. */
const LEVEL = 0.015;

/**
 * How far down a kept thing's sides go to meet uneven ground, at the most,
 * in metres. Past that it is over the edge of a stone, and hangs over it as
 * a letter left on a step does.
 */
const SIDES_DOWN = 0.025;

/** How far off its own spot a kept thing is tried: in rings about it. */
const RINGS: readonly (readonly [number, number])[] = Array.from(
  { length: NUDGES * SIDES },
  (_, index) => {
    const out = (Math.floor(index / SIDES) + 1) * NUDGE;
    const round = ((index % SIDES) / SIDES) * TAU;

    return [Math.cos(round) * out, Math.sin(round) * out] as const;
  }
);

/** A spot tried for a kept thing, and how uneven what is under it there is. */
interface Tried {
  patch: Outline;
  sunk: number;
  x: number;
  z: number;
}

const tryAt = (ground: Ground, x: number, z: number, turn: number): Tried => {
  const patch = boxOutline([x, z], PATCH, turn);

  return { patch, sunk: restingOn(ground, patch).sunk, x, z };
};

/** Of some spots tried, the one where what is under it is least uneven. */
const nearestToLevel = (tried: readonly Tried[], otherwise: Tried): Tried => {
  let [least = otherwise] = tried;

  for (const next of tried) {
    if (next.sunk < least.sunk) {
      least = next;
    }
  }

  return least;
};

/**
 * Finds a kept thing a spot to lie level at: wholly on a paving stone or
 * wholly off them, and not across the edge of one. The nearest such spot to
 * its own is taken, clear of what has been set down already, and where
 * there is none, the one where it lies nearest to level.
 */
const settle = (
  ground: Ground,
  taken: readonly Outline[],
  [x, z]: readonly [number, number],
  turn: number
): Tried => {
  const own = tryAt(ground, x, z, turn);

  const tried = [
    own,
    ...RINGS.map(([across, down]) => tryAt(ground, x + across, z + down, turn)),
  ];

  const free = tried.filter((spot) => {
    const wide = boxOutline(
      [spot.x, spot.z],
      [PATCH[0] + ROOM, PATCH[1] + ROOM],
      turn
    );

    return !taken.some((other) => overlapping(wide, other));
  });

  const open = free.length > 0 ? free : tried;

  return open.find(({ sunk }) => sunk <= LEVEL) ?? nearestToLevel(open, own);
};

/** One thing Pikku kept, where it lies and what it rests on. */
export interface Lying {
  kind: GiftKind;
  /** The ground it covers. */
  foot: Outline;
  rest: Rest;
  /** How far round the upright it is turned. */
  turn: number;
  x: number;
  z: number;
}

const footOf = (kind: GiftKind, x: number, z: number, turn: number): Outline =>
  kind === "note"
    ? boxOutline([x, z], [NOTE.wide, NOTE.deep], turn)
    : boxOutline([x, z], [FRAME.wide, FRAME.deep], turn);

/**
 * Where each thing Pikku kept lies. It is set down on whatever is under it,
 * the ground or a paving stone, and never at the height of the ground under
 * its middle alone: that left the paving lying over it.
 */
export const keptAt = (
  ground: Ground,
  gifts: readonly GiftOnMap[]
): Lying[] => {
  const lying: Lying[] = [];
  const drawn = new Map<string, number>();
  const taken: Outline[] = [];

  for (const gift of gifts) {
    const count = drawn.get(gift.place) ?? 0;

    if (gift.state === "kept" && count < DRAWN_PER_PLACE) {
      drawn.set(gift.place, count + 1);
      const base = GIFTS_AT[gift.place];
      const along = count % IN_A_ROW;

      const spot = toGround({
        x: base.x + (along - 1) * ALONG,
        y: base.y + (along % 2) * STAGGER + Math.floor(count / IN_A_ROW) * ROW,
      });

      const turn = hashUnit(count, 5) * 1.2 - 0.6;
      const { patch, x, z } = settle(ground, taken, [spot.x, spot.z], turn);
      const foot = footOf(gift.kind, x, z, turn);

      taken.push(patch);
      lying.push({
        foot,
        kind: gift.kind,
        rest: restingOn(ground, foot),
        turn,
        x,
        z,
      });
    }
  }

  return lying;
};

/** A note in its envelope, with its seal on top. */
const layNote = (into: Form, { rest, turn, x, z }: Lying): void => {
  const down = Math.min(rest.sunk, SIDES_DOWN);

  box(
    into,
    [x, rest.on - down, z],
    [NOTE.wide, NOTE.thick + down, NOTE.deep],
    PAPER_KEPT,
    turn
  );
  box(into, [x, rest.on + NOTE.thick, z], [0.09, 0.012, 0.09], TRIM_KEPT, turn);
};

/** A picture in its frame, standing, with a prop behind it. */
const layPicture = (
  into: Form,
  ground: Ground,
  { rest, turn, x, z }: Lying
): void => {
  const down = Math.min(rest.sunk, SIDES_DOWN);
  const propX = x + Math.sin(turn) * 0.1;
  const propZ = z + Math.cos(turn) * 0.1 + 0.12;

  box(
    into,
    [x, rest.on - down, z],
    [FRAME.wide, FRAME.tall + down, FRAME.deep],
    TIMBER_KEPT,
    turn
  );
  box(
    into,
    [x - Math.sin(turn) * 0.022, rest.on + 0.05, z - Math.cos(turn) * 0.022],
    [0.3, 0.24, 0.01],
    PAPER_KEPT,
    turn
  );
  // The prop goes down to the ground under its own foot, which may be lower
  // than what the frame stands on.
  beam(
    into,
    [x, rest.on + 0.3, z],
    [propX, Math.min(rest.on, ground.heightAt(propX, propZ)), propZ],
    0.03,
    TRIM_KEPT
  );
};

/** Sets down everything Pikku kept, each near the place it was found at. */
export const layKept = (
  into: Form,
  ground: Ground,
  gifts: readonly GiftOnMap[]
): void => {
  for (const lying of keptAt(ground, gifts)) {
    if (lying.kind === "note") {
      layNote(into, lying);
    } else {
      layPicture(into, ground, lying);
    }
  }
};
