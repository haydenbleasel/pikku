import type { Point } from "../../world/map.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import { coveShare, inlandOf, nearestOnTracks } from "./ground.ts";
import { HILL, BED, ORCHARD, PATCH, POOL, reachIn } from "./island.ts";
import {
  FLAG_AT,
  OFFICE_FLOOR,
  SHED,
  CAFE,
  clearOf,
  clearOfOfficeFront,
  outsideHaunts,
} from "./layout.ts";
import { TAU } from "./maths.ts";
import { clearOfCovers, lushAt, wetAt } from "./meadow.ts";
import { noise, patchy } from "./noise.ts";
import { ORCHARD_TREES } from "./orchard.ts";
import type { Rgb } from "./palette.ts";
import {
  BROOM,
  LAVENDER,
  LEAF,
  MYRTLE,
  OLEANDER,
  ROSEMARY,
  ROSEMARY_BLOOM,
  SILVER_LEAF,
  SILVER_LEAF_DARK,
  blend,
  shade,
} from "./palette.ts";
import {
  growAgave,
  growCypress,
  growFern,
  growOlive,
  growOrange,
  growPine,
  growShrub,
  growTeaTree,
} from "./plants.ts";
import { offSight, offWays } from "./sight.ts";
import { onGround } from "./site.ts";
import type { Site } from "./site.ts";
import { clearOfThings } from "./things.ts";

/**
 * What grows on the island: the trees, a few set down by hand and the rest
 * wherever there is room for one, and the shrubs and ferns between them.
 * The Leafy Patch is planted in its own file, and the grass in another.
 */

export type TreeKind = "pine" | "cypress" | "olive" | "orange" | "tea-tree";

export interface Planted extends Point {
  kind: TreeKind;
  /** How tall it is, in metres. */
  height: number;
  /** What it leans towards, on the map. */
  towards: Point;
  /** How far it leans, as an angle. */
  lean: number;
}

const SEA_SOUTH: Point = { x: 520, y: 900 };
const SEA_EAST: Point = { x: 1200, y: 380 };
const SEA_WEST: Point = { x: -200, y: 380 };
const SEA_NORTH: Point = { x: 520, y: -300 };

/** The trees set down by hand, where each place wants one. */
const SET: readonly Omit<Planted, "kind">[] = [
  // The Hollow: a ring of them round the bed. These five are tea-trees,
  // whose stems lean apart by themselves, so the lean and the side given
  // here are not used.
  { height: 5.4, lean: 0.34, towards: BED, x: 168, y: 276 },
  { height: 4.8, lean: 0.3, towards: BED, x: 176, y: 322 },
  { height: 5.8, lean: 0.28, towards: BED, x: 204, y: 266 },
  { height: 6.2, lean: 0.24, towards: BED, x: 150, y: 300 },
  { height: 4.4, lean: 0.3, towards: BED, x: 236, y: 330 },
  // The Leafy Patch.
  { height: 4.6, lean: 0.26, towards: PATCH, x: 334, y: 162 },
  { height: 5.2, lean: 0.22, towards: SEA_NORTH, x: 424, y: 158 },
  // The Lookout: one, bent by the wind.
  { height: 4.2, lean: 0.42, towards: SEA_EAST, x: 545, y: 110 },
  // The Shed.
  { height: 5.6, lean: 0.3, towards: SEA_NORTH, x: 772, y: 238 },
  { height: 4.4, lean: 0.26, towards: SEA_EAST, x: 746, y: 214 },
  // The Cafe.
  { height: 5.4, lean: 0.26, towards: SEA_EAST, x: 846, y: 374 },
  { height: 4.6, lean: 0.3, towards: SEA_SOUTH, x: 806, y: 452 },
  // The Jetty.
  { height: 5.2, lean: 0.34, towards: SEA_SOUTH, x: 796, y: 598 },
  { height: 4.4, lean: 0.3, towards: SEA_EAST, x: 882, y: 512 },
  // The Cove.
  { height: 5, lean: 0.32, towards: SEA_SOUTH, x: 232, y: 504 },
  { height: 4.6, lean: 0.3, towards: SEA_SOUTH, x: 366, y: 508 },
  // The Soak.
  { height: 5.2, lean: 0.3, towards: POOL, x: 558, y: 446 },
  { height: 4.4, lean: 0.34, towards: POOL, x: 470, y: 452 },
  // Along the shore and across the middle.
  { height: 4.8, lean: 0.3, towards: SEA_WEST, x: 130, y: 390 },
  { height: 5.2, lean: 0.26, towards: SEA_WEST, x: 150, y: 480 },
  { height: 4.6, lean: 0.3, towards: SEA_SOUTH, x: 430, y: 612 },
  { height: 5, lean: 0.28, towards: SEA_SOUTH, x: 566, y: 622 },
  { height: 4.4, lean: 0.32, towards: SEA_SOUTH, x: 712, y: 616 },
  { height: 4.8, lean: 0.3, towards: SEA_EAST, x: 858, y: 300 },
  { height: 4.2, lean: 0.34, towards: SEA_EAST, x: 790, y: 168 },
  { height: 4.6, lean: 0.3, towards: SEA_NORTH, x: 700, y: 82 },
  { height: 4.4, lean: 0.3, towards: SEA_NORTH, x: 452, y: 104 },
  { height: 5, lean: 0.26, towards: SEA_NORTH, x: 326, y: 138 },
  { height: 5.4, lean: 0.28, towards: SEA_WEST, x: 196, y: 204 },
  { height: 4.6, lean: 0.3, towards: SEA_SOUTH, x: 560, y: 520 },
  { height: 5, lean: 0.24, towards: SEA_WEST, x: 330, y: 360 },
  { height: 4.4, lean: 0.3, towards: SEA_EAST, x: 690, y: 480 },
  { height: 4.8, lean: 0.28, towards: SEA_WEST, x: 300, y: 430 },
];

/** The trees round the bed in the Hollow are tea-trees; the rest, pines. */
const HOLLOW_TREES = 5;

const HAND: readonly Planted[] = SET.map((tree, index) => ({
  ...tree,
  kind: index < HOLLOW_TREES ? "tea-tree" : "pine",
}));

/** How near the sea, a track and a line of sight a wild tree may stand. */
const TREE_INLAND = 13;
const TREE_OFF_TRACK = 14;
const TREE_OFF_SIGHT = 8;
const TREE_OFF_WALLS = 12;
const TREE_OFF_THINGS = 9;

/** How far a tree and a shrub keep from the ways out to the landmarks. */
const TREE_OFF_WAY = 10;
const SHRUB_OFF_WAY = 5;

/** How far a tree keeps from where animals live, so its crown is off them. */
const TREE_OFF_HAUNTS = 9;

/** How near two trees may stand, and how near the flag one may. */
const TREE_APART = 15;
const FLAG_CLEAR = 40;

/** How far out of the orchard a wild tree keeps, and a shrub. */
const TREE_OFF_ORCHARD = 1.25;
const SHRUB_OFF_ORCHARD = 1.08;

/** Whether there is room at a point for something as big as a tree. */
const roomFor = (point: Point): boolean =>
  inlandOf(point) > TREE_INLAND &&
  nearestOnTracks(point).distance > TREE_OFF_TRACK &&
  offSight(point) > TREE_OFF_SIGHT &&
  offWays(point) > TREE_OFF_WAY &&
  coveShare(point) < 0.15 &&
  reachIn(POOL, point) > 1.5 &&
  reachIn(PATCH, point) > 1.35 &&
  reachIn(BED, point) > 1.7 &&
  reachIn(ORCHARD, point) > TREE_OFF_ORCHARD &&
  clearOf(SHED, point) > TREE_OFF_WALLS &&
  clearOf(CAFE, point) > TREE_OFF_WALLS &&
  clearOf(OFFICE_FLOOR, point) > TREE_OFF_WALLS &&
  clearOfOfficeFront(point) > TREE_OFF_THINGS &&
  clearOfCovers(point) > TREE_OFF_WALLS &&
  clearOfThings(point) > TREE_OFF_THINGS &&
  outsideHaunts(point) > TREE_OFF_HAUNTS &&
  Math.hypot(point.x - FLAG_AT.x, point.y - FLAG_AT.y) > FLAG_CLEAR;

/** What kind of tree takes to a point: it goes by the ground. */
const kindAt = (point: Point, chance: number): TreeKind => {
  if (wetAt(point) > 0.3) {
    return chance < 0.7 ? "tea-tree" : "olive";
  }

  if (reachIn(HILL, point) < 1) {
    return chance < 0.45 ? "cypress" : "pine";
  }

  const drift = noise(point.x / 120, point.y / 120, 50) * 0.7 + chance * 0.3;

  if (drift < 0.42) {
    return "olive";
  }

  return drift < 0.62 ? "pine" : "cypress";
};

/** How tall each kind grows, shortest and tallest, in metres. */
const HEIGHTS: Readonly<Record<TreeKind, readonly [number, number]>> = {
  cypress: [5.4, 9],
  olive: [3.4, 4.8],
  orange: [3.3, 4.1],
  pine: [5, 7],
  "tea-tree": [4.2, 6],
};

/** How far apart the spots tried for a wild tree are, in map units. */
const GROVE = 27;

/** How big a grove or a clearing is, in map units. */
const GROVE_SIZE = 140;
const MIDDLE: Point = { x: 500, y: 350 };

/** The trees that grow wherever there is room, in groves. */
const wild = (): Planted[] => {
  const found: Planted[] = [];

  for (let row = 0; row * GROVE < MAP_HEIGHT; row += 1) {
    for (let column = 0; column * GROVE < MAP_WIDTH; column += 1) {
      const seed = row * 131 + column;
      const roll = (turn: number): number => hashUnit(seed + 4001, turn);

      const at = {
        x: (column + roll(1)) * GROVE,
        y: (row + roll(2)) * GROVE,
      };

      const crowded = [...HAND, ...found].some(
        (other) => Math.hypot(other.x - at.x, other.y - at.y) < TREE_APART
      );

      const grove = patchy(at.x / GROVE_SIZE, at.y / GROVE_SIZE, 40);

      if (!crowded && grove > 0.47 && roomFor(at)) {
        const kind = kindAt(at, roll(3));
        const [short, tall] = HEIGHTS[kind];
        found.push({
          ...at,
          height: short + (tall - short) * roll(4),
          kind,
          lean: 0.2 + roll(5) * 0.16,
          // Whatever leans, leans out towards the sea.
          towards: {
            x: at.x + (at.x - MIDDLE.x),
            y: at.y + (at.y - MIDDLE.y),
          },
        });
      }
    }
  }

  return found;
};

/** The trees that came up by themselves, which keep clear of what is set out. */
export const WILD_TREES: readonly Planted[] = wild();

/** The orange trees of the orchard, which stand up straight in their rows. */
const ORANGES: readonly Planted[] = ORCHARD_TREES.map((at, index) => {
  const [short, tall] = HEIGHTS.orange;

  return {
    ...at,
    height: short + (tall - short) * hashUnit(index, 4101),
    kind: "orange",
    lean: 0,
    towards: at,
  };
});

/** Every tree on the island. None stands on a track or in the camera's way. */
export const TREES: readonly Planted[] = [...HAND, ...WILD_TREES, ...ORANGES];

/** The trees are drawn this much smaller than they are listed. */
const SCALE = 0.82;

const plantTrees = (site: Site): void => {
  for (const [index, planted] of TREES.entries()) {
    const at = onGround(site, planted);
    const height = planted.height * SCALE;
    const seed = index * 17 + 3;

    const towards = Math.atan2(
      planted.towards.y - planted.y,
      planted.towards.x - planted.x
    );

    if (planted.kind === "cypress") {
      growCypress(site.growing, at, { height, seed });
    } else if (planted.kind === "orange") {
      growOrange(site.growing, at, {
        fruit: site.year.oranges,
        height,
        seed,
      });
    } else if (planted.kind === "olive") {
      growOlive(site.growing, at, { height, seed, towards });
    } else if (planted.kind === "tea-tree") {
      growTeaTree(site.growing, at, { height, seed });
    } else {
      growPine(site.growing, at, { height, lean: planted.lean, seed, towards });
    }

    // Most trees have a tuft or two at their foot: ferns where it is wet.
    // The orchard is kept clear under its trees.
    const tufts =
      planted.kind === "orange" ? 0 : Math.floor(hashUnit(index, 77) * 2.6);

    for (let tuft = 0; tuft < tufts; tuft += 1) {
      const round = hashUnit(index, 80 + tuft) * TAU;
      const out = 5 + hashUnit(index, 90 + tuft) * 6;

      const foot = {
        x: planted.x + Math.cos(round) * out,
        y: planted.y + Math.sin(round) * out,
      };

      const size = 0.45 + hashUnit(index, 95 + tuft) * 0.4;

      if (wetAt(foot) > 0.25) {
        growFern(site.growing, onGround(site, foot), size, index * 7 + tuft);
      } else {
        growAgave(site.growing, onGround(site, foot), size, index * 7 + tuft);
      }
    }
  }
};

interface ShrubKind {
  leaves: readonly [Rgb, Rgb];
  bloom?: Rgb;
  /** How big it grows, smallest and biggest, in metres. */
  size: readonly [number, number];
}

const SHRUBS: readonly ShrubKind[] = [
  {
    bloom: ROSEMARY_BLOOM,
    leaves: [shade(ROSEMARY, 0.8), ROSEMARY],
    size: [0.36, 0.7],
  },
  {
    bloom: LAVENDER,
    leaves: [SILVER_LEAF_DARK, SILVER_LEAF],
    size: [0.3, 0.55],
  },
  { leaves: [shade(MYRTLE, 0.9), blend(MYRTLE, LEAF, 0.3)], size: [0.4, 0.85] },
  {
    bloom: BROOM,
    leaves: [shade(MYRTLE, 0.9), blend(MYRTLE, LEAF, 0.5)],
    size: [0.4, 0.8],
  },
  {
    bloom: OLEANDER,
    leaves: [shade(MYRTLE, 0.9), blend(MYRTLE, SILVER_LEAF, 0.25)],
    size: [0.55, 1],
  },
  {
    leaves: [shade(ROSEMARY, 0.86), blend(ROSEMARY, SILVER_LEAF, 0.4)],
    size: [0.32, 0.66],
  },
];

/** How far apart the spots tried for a shrub are, and how they keep clear. */
const THICKET = 12;
const SHRUB_INLAND = 10;
const SHRUB_OFF_TRACK = 8.5;
const SHRUB_OFF_SIGHT = 5;
const SHRUB_OFF_WALLS = 5;
const SHRUB_OFF_THINGS = 4;
const SHRUB_OFF_HAUNTS = 3;

const roomForShrub = (point: Point): boolean =>
  inlandOf(point) > SHRUB_INLAND &&
  nearestOnTracks(point).distance > SHRUB_OFF_TRACK &&
  offSight(point) > SHRUB_OFF_SIGHT &&
  offWays(point) > SHRUB_OFF_WAY &&
  coveShare(point) < 0.15 &&
  reachIn(POOL, point) > 1.3 &&
  reachIn(PATCH, point) > 1.2 &&
  reachIn(BED, point) > 1.6 &&
  reachIn(ORCHARD, point) > SHRUB_OFF_ORCHARD &&
  clearOf(SHED, point) > SHRUB_OFF_WALLS &&
  clearOf(CAFE, point) > SHRUB_OFF_WALLS &&
  clearOf(OFFICE_FLOOR, point) > SHRUB_OFF_WALLS &&
  clearOfOfficeFront(point) > SHRUB_OFF_THINGS &&
  clearOfCovers(point) > SHRUB_OFF_WALLS &&
  clearOfThings(point) > SHRUB_OFF_THINGS &&
  outsideHaunts(point) > SHRUB_OFF_HAUNTS &&
  Math.hypot(point.x - FLAG_AT.x, point.y - FLAG_AT.y) > 12;

interface Thicket extends Point {
  seed: number;
  /** Where it comes in the order of planting, which is no order at all. */
  turn: number;
}

/** Where every shrub and fern grows, between the trees. */
const thickets = (): Thicket[] => {
  const found: Thicket[] = [];

  for (let row = 0; row * THICKET < MAP_HEIGHT; row += 1) {
    for (let column = 0; column * THICKET < MAP_WIDTH; column += 1) {
      const seed = row * 211 + column;
      const roll = (turn: number): number => hashUnit(seed + 6001, turn);

      const at = {
        x: (column + roll(1)) * THICKET,
        y: (row + roll(2)) * THICKET,
      };

      // Shrubs take the edges of the meadow more than its middle.
      const lush = lushAt(at);
      const wanted = 0.1 + lush * 0.34 + (lush > 0.05 && lush < 0.6 ? 0.14 : 0);

      if (roll(3) < wanted && roomForShrub(at)) {
        found.push({ ...at, seed, turn: roll(8) });
      }
    }
  }

  return found.toSorted((one, other) => one.turn - other.turn);
};

/**
 * Fills in between the trees with shrubs and ferns. They are planted in no
 * order, so that a machine which can only draw some of them draws them
 * thinly everywhere, and not thickly at one end of the island.
 */
export const fillIn = (site: Site): void => {
  for (const at of thickets()) {
    const roll = (turn: number): number => hashUnit(at.seed + 6001, turn);
    const spot = onGround(site, at);

    if (wetAt(at) > 0.3 && roll(4) < 0.6) {
      growFern(site.growing, spot, 0.4 + roll(5) * 0.45, at.seed);
    } else {
      // Each kind keeps to drifts of its own.
      const drift = noise(at.x / 70, at.y / 70, 60) * 0.75 + roll(6) * 0.25;
      const kind = SHRUBS[Math.floor(drift * SHRUBS.length)] ?? SHRUBS[0];

      if (kind) {
        const [small, big] = kind.size;
        growShrub(site.growing, spot, {
          bloom: kind.bloom,
          leaves: kind.leaves,
          seed: at.seed,
          size: small + (big - small) * roll(7),
        });
      }
    }
  }
};

/** Plants the trees. See `fillIn` for the rest. */
export const plant = (site: Site): void => {
  plantTrees(site);
};
