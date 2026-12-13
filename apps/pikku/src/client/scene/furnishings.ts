import { hashUnit } from "../../world/random.ts";
import { BED_AT, BED_MIDDLE, BED_RADIUS, BED_RINGS, BED_SEAM } from "./bed.ts";
import type { BedRing } from "./bed.ts";
import { pitchCamp } from "./camp.ts";
import { POOL_LEVEL } from "./ground.ts";
import { hung } from "./growth.ts";
import { POOL, toGround } from "./island.ts";
import {
  add,
  beam,
  box,
  createForm,
  facingOut,
  facingUp,
  levelRing,
  loft,
  triangle,
} from "./kit.ts";
import type { Vec } from "./kit.ts";
import { FLAG_AT } from "./layout.ts";
import { TAU } from "./maths.ts";
import {
  CANVAS,
  CUSHION,
  CUSHION_PIPING,
  CUSHION_SIDE,
  CUSHION_UNDER,
  TERRACOTTA,
  TIMBER,
  TIMBER_PALE,
  shade,
  vary,
} from "./palette.ts";
import type { Rgb } from "./palette.ts";
import { growReeds } from "./plants.ts";
import { boulder, ledge } from "./props.ts";
import { onGround } from "./site.ts";
import type { Site } from "./site.ts";

/**
 * The smaller things that make each place what it is: the bed in the
 * Hollow and the camp round it, the stones round the pool at the Soak, the
 * flag at the Lookout and what the tide left at the Cove.
 */

/** How many sides the cushion has, and how far its cloth is rumpled. */
const BED_SIDES = 12;
const RUMPLE = 0.012;

/** The ring of the top, counted in from the seam, that is the rim's crest. */
const CREST = 2;

/**
 * How far every other corner of the crest is pulled down, where the cloth is
 * gathered in towards the button, and how far the rest stand up between.
 */
const GATHERED = 0.045;
const PLUMPED = 0.02;

/** How far a corner of a soft ring is moved up or down from its height. */
const moved = (soft: number, side: number): number => {
  const rumple = (hashUnit(soft + 40, side) - 0.5) * 2 * RUMPLE;

  if (soft !== CREST) {
    return rumple;
  }

  return rumple + (side % 2 === 0 ? -GATHERED : PLUMPED);
};

/**
 * A ring of the cushion. A soft ring is turned half a side from the one
 * before it and pushed about a little, as stuffed cloth is. The rings of the
 * band round its side are not: a seam is sewn straight.
 */
const bedRing = (
  [x, y, z]: Vec,
  [reach, height]: BedRing,
  soft: number | null
): Vec[] => {
  const ring = levelRing(
    [x, y + height, z],
    BED_RADIUS * reach,
    BED_RADIUS * reach,
    { sides: BED_SIDES, turn: soft !== null && soft % 2 === 1 ? 0.5 : 0 }
  );

  return soft === null
    ? ring
    : ring.map(([px, py, pz], side): Vec => [px, py + moved(soft, side), pz]);
};

/** The band round the cushion's side: its underside, its cloth, its piping. */
const bedSide = (ring: number, side: number): Rgb => {
  if (ring === 0) {
    return CUSHION_UNDER;
  }

  return ring === BED_SEAM - 1
    ? CUSHION_PIPING
    : vary(CUSHION_SIDE, hashUnit(ring + 7, side), 0.03);
};

/** How much darker the cloth is down in the dip round the button. */
const DIP_SHADE = 0.87;

/** The bands of the top, counted in from the seam, that are the dip's walls. */
const DIP_FROM = 3;
const DIP_TO = 5;

const bedTop = (ring: number, side: number): Rgb => {
  const cloth = vary(CUSHION, hashUnit(ring + 50, side), 0.04);

  return ring >= DIP_FROM && ring < DIP_TO ? shade(cloth, DIP_SHADE) : cloth;
};

/** Where on the cushion's side its label is sewn, going round from the east. */
const LABEL_ROUND = (TAU * 2.5) / BED_SIDES;

const buildBed = (site: Site): void => {
  const at = onGround(site, BED_AT);

  const side = createForm();
  loft(
    side,
    BED_RINGS.slice(0, BED_SEAM + 1).map((ring) => bedRing(at, ring, null)),
    { side: bedSide }
  );
  add(site.solid, facingOut(side));

  // The top is stretched from the seam, which is straight, in to the button.
  const rings = BED_RINGS.slice(BED_SEAM).map((ring, index) =>
    bedRing(at, ring, index === 0 ? null : index)
  );

  const top = createForm();
  loft(top, rings, { side: bedTop });
  const middle: Vec = [at[0], at[1] + BED_MIDDLE, at[2]];
  const button = rings.at(-1) ?? [];

  for (const [index, point] of button.entries()) {
    const next = button[(index + 1) % button.length];

    if (next) {
      triangle(top, middle, point, next, bedTop(rings.length, index));
    }
  }

  add(site.solid, facingUp(top));

  // A small cloth label, sewn into the side.
  const out = BED_RADIUS * Math.cos(Math.PI / BED_SIDES) + 0.002;
  box(
    site.solid,
    [
      at[0] + Math.cos(LABEL_ROUND) * out,
      at[1] + 0.075,
      at[2] + Math.sin(LABEL_ROUND) * out,
    ],
    [0.075, 0.11, 0.02],
    CANVAS,
    Math.PI / 2 - LABEL_ROUND
  );
};

/** How many stones ring the pool, and which way round is left open. */
const RIM_STONES = 13;
const OPEN_TOWARDS = -Math.PI / 2;
const OPEN_WIDTH = 0.5;

const ringPool = (site: Site): void => {
  for (let index = 0; index < RIM_STONES; index += 1) {
    const round = ((index + hashUnit(index, 21) * 0.5) / RIM_STONES) * TAU;

    const off = Math.abs(
      Math.atan2(Math.sin(round - OPEN_TOWARDS), Math.cos(round - OPEN_TOWARDS))
    );

    if (off > OPEN_WIDTH) {
      const reach = 1.06 + hashUnit(index, 22) * 0.14;

      const spot = toGround({
        x: POOL.x + Math.cos(round) * POOL.radiusX * reach,
        y: POOL.y + Math.sin(round) * POOL.radiusY * reach,
      });

      ledge(
        site.solid,
        [spot.x, POOL_LEVEL, spot.z],
        [
          0.5 + hashUnit(index, 23) * 0.5,
          0.12 + hashUnit(index, 24) * 0.2,
          0.9,
        ],
        index + 700
      );
    }
  }

  // Reeds along the far side.
  for (let index = 0; index < 13; index += 1) {
    const round = 0.4 + index * 0.19 + hashUnit(index, 31) * 0.12;
    const out = 0.9 + hashUnit(index, 33) * 0.1;

    const spot = toGround({
      x: POOL.x + Math.cos(round) * POOL.radiusX * out,
      y: POOL.y + Math.sin(round) * POOL.radiusY * out,
    });

    growReeds(
      site.growing,
      [spot.x, POOL_LEVEL - 0.1, spot.z],
      0.9 + hashUnit(index, 32) * 0.7,
      index + 720
    );
  }
};

const POLE = 4.4;

/** How long the flag is, and how many strips it is cut into. */
const FLAG_LONG = 1.5;
const FLAG_STRIPS = 6;

const raiseFlag = (site: Site): void => {
  const [x, y, z] = onGround(site, FLAG_AT);

  for (const [index, radius] of [0.62, 0.44, 0.28].entries()) {
    ledge(
      site.solid,
      [x, y + index * 0.16, z],
      [radius, 0.16, 0.3],
      index + 800
    );
  }

  beam(site.solid, [x, y, z], [x, y + POLE, z], [0.14, 0.08], TIMBER);
  // The flag is a pennant, cut into strips so that it can ripple.
  const cloth = createForm();

  const edge = (share: number, sign: number): Vec => [
    x + share * FLAG_LONG,
    y + POLE - 0.48 + sign * 0.38 * (1 - share),
    z + share * FLAG_LONG * 0.2,
  ];

  for (let strip = 0; strip < FLAG_STRIPS; strip += 1) {
    const from = strip / FLAG_STRIPS;
    const to = (strip + 1) / FLAG_STRIPS;
    const colour = shade(TERRACOTTA, strip % 2 === 0 ? 1 : 0.94);

    const corners = [
      edge(from, 1),
      edge(from, -1),
      edge(to, -1),
      edge(to, 1),
    ] as const;

    const [a, b, c, d] = corners;
    triangle(cloth, a, b, c, colour);
    triangle(cloth, a, c, d, colour);
    triangle(cloth, a, c, b, shade(colour, 0.9));
    triangle(cloth, a, d, c, shade(colour, 0.9));
  }

  hung(site.growing, cloth, (clothX) => ((clothX - x) / FLAG_LONG) * 0.36);
};

const strewCove = (site: Site): void => {
  const log = onGround(site, { x: 342, y: 548 });
  beam(
    site.solid,
    [log[0] - 1.1, log[1] + 0.1, log[2] - 0.3],
    [log[0] + 1.2, log[1] + 0.16, log[2] + 0.4],
    [0.3, 0.2],
    TIMBER_PALE,
    6
  );

  for (const [index, at] of [
    { x: 226, y: 566 },
    { x: 238, y: 578 },
    { x: 372, y: 570 },
    { x: 360, y: 584 },
  ].entries()) {
    boulder(
      site.solid,
      onGround(site, at),
      0.5 + (index % 2) * 0.35,
      index + 900
    );
  }

  box(
    site.solid,
    onGround(site, { x: 258, y: 532 }),
    [0.5, 0.36, 0.5],
    TIMBER_PALE,
    0.4
  );
};

/** Furnishes each place. */
export const furnish = (site: Site): void => {
  buildBed(site);
  pitchCamp(site);
  ringPool(site);
  raiseFlag(site);
  strewCove(site);
};
