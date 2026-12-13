import type { Point } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import { hung } from "./growth.ts";
import {
  add,
  beam,
  blob,
  createForm,
  facingOut,
  levelRing,
  loft,
  placedAt,
  triangle,
} from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { TAU } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  BOAT_BLUE,
  CANVAS,
  IRON,
  POPPY,
  STRAW,
  TERRACOTTA_DARK,
  TIMBER,
  TIMBER_DARK,
  TIMBER_PALE,
  shade,
  vary,
} from "./palette.ts";
import { orange } from "./props.ts";
import { onGround } from "./site.ts";
import type { Site } from "./site.ts";

/**
 * The old orchard, in the middle of the island's west: a dozen orange trees
 * in rows, and what was left among them when the picking stopped. Nothing
 * here does anything. Where the trees stand is settled here, and they are
 * planted with the rest of the island's trees.
 */

/** Where the rows run, and where the trees stand along them, on the map. */
const ROWS = [298, 322, 346, 370] as const;
const ALONG = [356, 380, 404] as const;

/** How far a tree may stand out of line, in map units. */
const OUT_OF_LINE = 2.5;

/** Where each orange tree stands. */
export const ORCHARD_TREES: readonly Point[] = ROWS.flatMap((y, row) =>
  ALONG.map((x, column) => {
    const seed = row * 3 + column;

    return {
      x: x + (hashUnit(seed, 301) - 0.5) * 2 * OUT_OF_LINE,
      y: y + (hashUnit(seed, 302) - 0.5) * 2 * OUT_OF_LINE,
    };
  })
);

/** The tree the ladder leans on, and the side of it the ladder is on. */
const LADDER_TREE = 4;
const LADDER_SIDE = 0.5;

/** How far out from the trunk the ladder's feet are, in map units. */
const LADDER_OUT = 5.5;

const ladderAt = (): Point => {
  const tree = ORCHARD_TREES[LADDER_TREE] ?? { x: 380, y: 322 };

  return {
    x: tree.x + Math.cos(LADDER_SIDE) * LADDER_OUT,
    y: tree.y + Math.sin(LADDER_SIDE) * LADDER_OUT,
  };
};

const LADDER: Point = ladderAt();

const BASKETS: readonly Point[] = [
  { x: LADDER.x + 4.5, y: LADDER.y + 2.5 },
  { x: 367, y: 357 },
  { x: 371, y: 360.5 },
];

const BARROW: Point = { x: 393, y: 359 };

/** The scarecrow, and the way it faces, as an angle on the map. */
const SCARECROW: Point = { x: 333, y: 318 };
const SCARECROW_FACES = 2.6;

/** Every spot in the orchard where a thing stands, for keeping clear of. */
export const ORCHARD_THINGS: readonly Point[] = [
  LADDER,
  ...BASKETS,
  BARROW,
  SCARECROW,
];

/** How high the ladder reaches, and how wide it is at its feet, in metres. */
const LADDER_HEIGHT = 2.1;
const LADDER_WIDTH = 0.42;
const RUNGS = 6;

/**
 * A ladder, leaning: its feet at the middle and its top towards -z, as far
 * off as the trunk it leans on.
 */
const ladderForm = (): Form => {
  const form = createForm();
  const lean = LADDER_OUT * 0.2 - 0.12;

  const railAt = (side: number, share: number): Vec => [
    side * (LADDER_WIDTH / 2) * (1 - share * 0.22),
    LADDER_HEIGHT * share,
    -lean * share,
  ];

  for (const side of [-1, 1]) {
    beam(form, railAt(side, -0.04), railAt(side, 1), 0.05, TIMBER_PALE);
  }

  for (let rung = 1; rung <= RUNGS; rung += 1) {
    const share = rung / (RUNGS + 1);
    beam(form, railAt(-1, share), railAt(1, share), 0.035, TIMBER);
  }

  return form;
};

/** A level ring of eight points about the upright, at a height. */
const ring = (y: number, radius: number): Vec[] =>
  levelRing([0, y, 0], radius, radius, { sides: 8 });

/** The rim of a tray at a height: so wide, so long, and so far along. */
const rim = (y: number, wide: number, long: number, along: number): Vec[] => [
  [-wide, y, along - long],
  [wide, y, along - long],
  [wide, y, along + long],
  [-wide, y, along + long],
];

/** How many oranges show at the top of a full basket. */
const HEAPED = 6;

/** A woven basket, full of oranges. */
const basketForm = (seed: number): Form => {
  const weave = vary(STRAW, hashUnit(seed, 311), 0.08);

  const form = createForm();
  loft(
    form,
    [ring(0, 0.17), ring(0.12, 0.22), ring(0.24, 0.25), ring(0.28, 0.26)],
    {
      end: TERRACOTTA_DARK,
      side: (level) => (level === 1 ? shade(weave, 0.86) : weave),
      start: shade(weave, 0.8),
    }
  );
  const basket = facingOut(form);

  for (let fruit = 0; fruit < HEAPED; fruit += 1) {
    const round = (fruit / (HEAPED - 1)) * TAU;
    const out = fruit === 0 ? 0 : 0.13;

    orange(
      basket,
      [Math.cos(round) * out, fruit === 0 ? 0.36 : 0.3, Math.sin(round) * out],
      0.085,
      seed * 13 + fruit
    );
  }

  return basket;
};

/** A wheelbarrow with a load of oranges, its wheel towards -z. */
const barrowForm = (): Form => {
  const tray = createForm();

  loft(tray, [rim(0.34, 0.2, 0.26, 0), rim(0.58, 0.3, 0.42, -0.04)], {
    end: TERRACOTTA_DARK,
    side: () => BOAT_BLUE,
    start: shade(BOAT_BLUE, 0.8),
  });
  const form = facingOut(tray);

  // The wheel, on its axle, and the two struts that hold it.
  beam(form, [-0.04, 0.17, -0.56], [0.04, 0.17, -0.56], 0.34, IRON, 8);

  for (const side of [-1, 1]) {
    beam(
      form,
      [side * 0.07, 0.17, -0.56],
      [side * 0.2, 0.36, -0.2],
      0.04,
      TIMBER_DARK
    );
    beam(
      form,
      [side * 0.22, 0.4, 0.2],
      [side * 0.27, 0.56, 0.95],
      0.045,
      TIMBER
    );
    beam(
      form,
      [side * 0.21, 0.36, 0.24],
      [side * 0.22, 0, 0.3],
      0.04,
      TIMBER_DARK
    );
  }

  for (let fruit = 0; fruit < 9; fruit += 1) {
    const round = hashUnit(fruit, 321) * TAU;
    const out = hashUnit(fruit, 322) * 0.2;

    orange(
      form,
      [
        Math.cos(round) * out,
        0.62 + (0.2 - out) * 0.5,
        -0.04 + Math.sin(round) * out * 1.5,
      ],
      0.085,
      700 + fruit
    );
  }

  return form;
};

/** How high the scarecrow's arms are, and how far each reaches, in metres. */
const ARMS = 1.3;
const ARM_REACH = 0.62;

/** The scarecrow's post, its arms, its head and its hat, facing +z. */
const scarecrowForm = (): Form => {
  const form = createForm();
  beam(form, [0, -0.25, 0], [0, 1.6, 0], [0.08, 0.06], TIMBER_DARK);
  beam(form, [-ARM_REACH, ARMS, 0], [ARM_REACH, ARMS, 0], 0.05, TIMBER_DARK);
  blob(form, [0, 1.72, 0], {
    colour: (chance) => vary(CANVAS, chance, 0.05),
    radius: [0.17, 0.19, 0.17],
    roughness: 0.1,
    seed: 331,
  });

  const hat = createForm();
  loft(hat, [ring(1.83, 0.36), ring(1.86, 0.17), ring(2.02, 0.12)], {
    end: STRAW,
    side: (level) => (level === 0 ? STRAW : shade(STRAW, 0.9)),
    start: shade(STRAW, 0.8),
  });
  add(form, facingOut(hat));

  // A tuft of straw at each cuff.
  for (const side of [-1, 1]) {
    for (let straw = 0; straw < 3; straw += 1) {
      beam(
        form,
        [side * ARM_REACH, ARMS, 0],
        [
          side * (ARM_REACH + 0.16),
          ARMS + (straw - 1) * 0.09,
          (straw - 1) * 0.05,
        ],
        0.025,
        STRAW,
        3
      );
    }
  }

  return form;
};

/** A panel of cloth, seen from both sides, with its top edge along a line. */
const panel = (
  into: Form,
  [left, right]: readonly [number, number],
  [top, bottom]: readonly [number, number],
  colour: Rgb
): void => {
  const strips = 3;

  for (let strip = 0; strip < strips; strip += 1) {
    const upper = top + ((bottom - top) * strip) / strips;
    const lower = top + ((bottom - top) * (strip + 1)) / strips;
    const tone = shade(colour, strip % 2 === 0 ? 1 : 0.94);
    const a: Vec = [left, upper, 0.05];
    const b: Vec = [left, lower, 0.05];
    const c: Vec = [right, lower, 0.05];
    const d: Vec = [right, upper, 0.05];
    triangle(into, a, b, c, tone);
    triangle(into, a, c, d, tone);
    triangle(into, a, c, b, shade(tone, 0.86));
    triangle(into, a, d, c, shade(tone, 0.86));
  }
};

/** The scarecrow's shirt: a body and two sleeves, hung from its arms. */
const shirtForm = (): Form => {
  const form = createForm();
  panel(form, [-0.27, 0.27], [ARMS + 0.06, 0.62], BOAT_BLUE);
  panel(form, [-ARM_REACH + 0.04, -0.27], [ARMS + 0.07, ARMS - 0.3], BOAT_BLUE);
  panel(form, [0.27, ARM_REACH - 0.04], [ARMS + 0.07, ARMS - 0.3], BOAT_BLUE);
  panel(form, [-0.16, 0.02], [0.98, 0.78], POPPY);

  return form;
};

/** How many oranges have dropped under a tree, at the most. */
const DROPPED = 3;

/** The oranges lying in the grass under the trees, once they are ripe. */
const dropFruit = (site: Site): void => {
  if (site.year.oranges !== "ripe") {
    return;
  }

  for (const [index, tree] of ORCHARD_TREES.entries()) {
    const count = Math.floor(hashUnit(index, 341) * (DROPPED + 1));

    for (let fruit = 0; fruit < count; fruit += 1) {
      const round = hashUnit(index, 350 + fruit) * TAU;
      const out = 3 + hashUnit(index, 360 + fruit) * 4.5;

      const [x, y, z] = onGround(site, {
        x: tree.x + Math.cos(round) * out,
        y: tree.y + Math.sin(round) * out,
      });

      orange(site.solid, [x, y + 0.06, z], 0.085, index * 31 + fruit);
    }
  }
};

/** Sets out what is left in the orchard. The trees are planted elsewhere. */
export const tendOrchard = (site: Site): void => {
  const tree = ORCHARD_TREES[LADDER_TREE];

  if (tree) {
    // The ladder is built leaning towards -z, and turned to face its tree.
    const turn = Math.atan2(LADDER.x - tree.x, LADDER.y - tree.y);
    add(site.solid, ladderForm(), placedAt(...onGround(site, LADDER), turn));
  }

  for (const [index, basket] of BASKETS.entries()) {
    add(
      site.solid,
      basketForm(index),
      placedAt(...onGround(site, basket), hashUnit(index, 371) * TAU)
    );
  }

  add(site.solid, barrowForm(), placedAt(...onGround(site, BARROW), 0.7));

  const stood = placedAt(
    ...onGround(site, SCARECROW),
    Math.PI / 2 - SCARECROW_FACES
  );

  add(site.solid, scarecrowForm(), stood);

  const shirt = createForm();
  add(shirt, shirtForm(), stood);
  const [, foot] = onGround(site, SCARECROW);
  // The shirt is fast along the arms, and freer the further it hangs.
  hung(site.growing, shirt, (_x, y) => Math.max(0, foot + ARMS - y) * 0.3);

  dropFruit(site);
};
