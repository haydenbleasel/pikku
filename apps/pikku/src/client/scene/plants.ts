import { hashUnit } from "../../world/random.ts";
import type { Oranges } from "../../world/year.ts";
import { rooted } from "./growth.ts";
import type { Growing } from "./growth.ts";
import {
  beam,
  blob,
  box,
  createForm,
  facingOut,
  quad,
  triangle,
} from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { TAU } from "./maths.ts";
import type { Rgb } from "./palette.ts";
import {
  AGAVE,
  CITRUS_LEAF,
  CITRUS_LEAF_PALE,
  CYPRESS,
  CYPRESS_DARK,
  DAISY,
  FERN,
  OLIVE_BARK,
  ORANGE,
  ORANGE_UNRIPE,
  REED,
  REED_HEAD,
  SILVER_LEAF,
  SILVER_LEAF_DARK,
  TEA_BARK,
  TEA_LEAF,
  TEA_LEAF_PALE,
  TRUNK,
  blend,
  shade,
  vary,
} from "./palette.ts";
import { agave, blade, leafy, orange, tree } from "./props.ts";

/**
 * Everything that grows on the island and is big enough to be a thing of
 * its own, as the grass is not. Each is built as a plain form and then
 * rooted, so that it stands fast at its foot and moves in the wind above.
 */

const roll = (seed: number, turn: number): number => hashUnit(seed, turn);

const between = (low: number, high: number, chance: number): number =>
  low + (high - low) * chance;

/** The colours of a plant's leaves, from its darkest to its palest. */
const leavesOf =
  (dark: Rgb, pale: Rgb) =>
  (chance: number): Rgb =>
    vary(blend(dark, pale, chance), chance, 0.06);

/** Builds a plant on its own, and roots it at `foot`. */
const grown = (
  into: Growing,
  build: (part: Form) => void,
  rooting: { foot: number; height: number; reach: number; stiff?: number }
): void => {
  const part = createForm();
  build(part);
  rooted(into, part, rooting);
};

export interface TreeLook {
  /** How tall it stands, in metres. */
  height: number;
  /** Which way it leans, as an angle on the ground, and how far. */
  towards: number;
  lean: number;
  seed: number;
}

/** A pine: a leaning trunk under three flat crowns. */
export const growPine = (into: Growing, at: Vec, look: TreeLook): void => {
  grown(
    into,
    (part) => {
      tree(part, at, look);
    },
    { foot: at[1], height: look.height, reach: look.height * 0.05, stiff: 0.2 }
  );
};

/** How many sides a cypress has, and its girth up its height. */
const CYPRESS_SIDES = 6;

const CYPRESS_GIRTH: readonly (readonly [number, number])[] = [
  [0.12, 0.42],
  [0.26, 1],
  [0.5, 0.86],
  [0.76, 0.5],
];

/** A cypress: a dark flame of a tree, tall and narrow. */
export const growCypress = (
  into: Growing,
  [x, y, z]: Vec,
  { height, seed }: { height: number; seed: number }
): void => {
  grown(
    into,
    (part) => {
      const girth = height * 0.03 + 0.05;
      beam(
        part,
        [x, y - 0.3, z],
        [x, y + height * 0.16, z],
        [girth, girth * 0.8],
        vary(TRUNK, roll(seed, 1), 0.08),
        5
      );
      const wide = height * between(0.11, 0.14, roll(seed, 2));

      const rings = CYPRESS_GIRTH.map(([up, share], level): Vec[] =>
        Array.from({ length: CYPRESS_SIDES }, (_, side): Vec => {
          const round = ((side + level * 0.5) / CYPRESS_SIDES) * TAU;

          const out =
            wide * share * between(0.82, 1.12, roll(seed + level, 10 + side));

          return [
            x + Math.cos(round) * out,
            y + height * up,
            z + Math.sin(round) * out,
          ];
        })
      );

      const leaves = createForm();
      const colour = leavesOf(CYPRESS_DARK, CYPRESS);
      const foot: Vec = [x, y + height * 0.08, z];

      const tip: Vec = [
        x + (roll(seed, 3) - 0.5) * wide * 0.5,
        y + height,
        z + (roll(seed, 4) - 0.5) * wide * 0.5,
      ];

      for (let side = 0; side < CYPRESS_SIDES; side += 1) {
        const next = (side + 1) % CYPRESS_SIDES;
        const lowest = rings[0] ?? [];
        const highest = rings.at(-1) ?? [];
        triangle(
          leaves,
          foot,
          lowest[side] ?? foot,
          lowest[next] ?? foot,
          colour(roll(seed, 20 + side) * 0.4)
        );
        triangle(
          leaves,
          tip,
          highest[side] ?? tip,
          highest[next] ?? tip,
          colour(0.6 + roll(seed, 30 + side) * 0.4)
        );

        for (let level = 0; level + 1 < rings.length; level += 1) {
          const lower = rings[level] ?? [];
          const upper = rings[level + 1] ?? [];
          quad(
            leaves,
            [
              lower[side] ?? foot,
              lower[next] ?? foot,
              upper[next] ?? tip,
              upper[side] ?? tip,
            ],
            colour(roll(seed + level, 40 + side))
          );
        }
      }

      part.positions.push(...facingOut(leaves).positions);
      part.colours.push(...leaves.colours);
    },
    { foot: y, height, reach: height * 0.055, stiff: 0.12 }
  );
};

/** An olive: a short twisted trunk, forking under round silvery crowns. */
export const growOlive = (
  into: Growing,
  [x, y, z]: Vec,
  { height, seed, towards }: { height: number; seed: number; towards: number }
): void => {
  grown(
    into,
    (part) => {
      const girth = height * 0.13;
      const bark = vary(OLIVE_BARK, roll(seed, 1), 0.08);

      const fork: Vec = [
        x + Math.cos(towards) * height * 0.08,
        y + height * 0.32,
        z + Math.sin(towards) * height * 0.08,
      ];

      beam(part, [x, y - 0.3, z], fork, [girth, girth * 0.72], bark, 5);
      const colour = leavesOf(SILVER_LEAF_DARK, SILVER_LEAF);
      const limbs = 3;

      for (let limb = 0; limb < limbs; limb += 1) {
        const round =
          towards + ((limb + roll(seed, 10 + limb) * 0.6) / limbs) * TAU;

        const out = height * between(0.22, 0.34, roll(seed, 20 + limb));

        const end: Vec = [
          fork[0] + Math.cos(round) * out,
          y + height * between(0.54, 0.66, roll(seed, 30 + limb)),
          fork[2] + Math.sin(round) * out,
        ];

        beam(
          part,
          fork,
          end,
          [girth * 0.52, girth * 0.28],
          shade(bark, 0.94),
          4
        );
        const size = height * between(0.24, 0.31, roll(seed, 40 + limb));
        blob(part, [end[0], end[1] + size * 0.3, end[2]], {
          colour,
          detail: 1,
          radius: [size, size * 0.72, size],
          roughness: 0.2,
          seed: seed + 3 + limb,
        });
      }

      const top = height * 0.3;
      blob(part, [fork[0], y + height * 0.8, fork[2]], {
        colour,
        detail: 1,
        radius: [top, top * 0.74, top],
        roughness: 0.2,
        seed: seed + 9,
      });
    },
    { foot: y, height, reach: height * 0.04, stiff: 0.3 }
  );
};

/** What shows all over an orange tree's crown, at one time of the year. */
interface Hanging {
  /** How many there are on a tree, and how big each is, in metres. */
  count: number;
  size: number;
  /** The colour of one, by a roll of its own. */
  colour: (chance: number) => Rgb;
}

/**
 * What hangs on an orange tree as the year goes round: blossom, then small
 * green fruit that fills out, turns and ripens.
 */
const HANGING: Readonly<Record<Oranges, Hanging>> = {
  blossom: { colour: () => DAISY, count: 44, size: 0.06 },
  green: { colour: () => ORANGE_UNRIPE, count: 14, size: 0.065 },
  ripe: { colour: () => ORANGE, count: 14, size: 0.1 },
  turning: {
    colour: (chance) => blend(ORANGE_UNRIPE, ORANGE, chance),
    count: 14,
    size: 0.09,
  },
};

interface OrangeLook {
  height: number;
  seed: number;
  /** How its fruit is, at the time of year. */
  fruit: Oranges;
}

/**
 * An orange tree: a short straight trunk under a round, dark crown with a
 * smaller one grown out of its side, and its blossom or its fruit showing
 * all over it.
 */
export const growOrange = (
  into: Growing,
  [x, y, z]: Vec,
  { height, seed, fruit: stage }: OrangeLook
): void => {
  const hanging = HANGING[stage];

  grown(
    into,
    (part) => {
      const girth = height * 0.075;
      const bark = vary(OLIVE_BARK, roll(seed, 1), 0.08);
      const crown: Vec = [x, y + height * 0.64, z];
      const colour = leavesOf(CITRUS_LEAF, CITRUS_LEAF_PALE);

      const reach: Vec = [
        height * between(0.39, 0.45, roll(seed, 2)),
        height * between(0.32, 0.37, roll(seed, 3)),
        height * between(0.39, 0.45, roll(seed, 4)),
      ];

      beam(part, [x, y - 0.3, z], crown, [girth, girth * 0.6], bark, 5);
      blob(part, crown, {
        colour,
        detail: 1,
        radius: reach,
        roughness: 0.16,
        seed: seed + 5,
      });

      const side = roll(seed, 6) * TAU;
      blob(
        part,
        [
          crown[0] + Math.cos(side) * reach[0] * 0.5,
          crown[1] - reach[1] * 0.2,
          crown[2] + Math.sin(side) * reach[2] * 0.5,
        ],
        {
          colour,
          radius: [reach[0] * 0.66, reach[1] * 0.62, reach[2] * 0.66],
          roughness: 0.16,
          seed: seed + 7,
        }
      );

      for (let fruit = 0; fruit < hanging.count; fruit += 1) {
        // Round the crown and from under its middle to near its top.
        const round =
          ((fruit + roll(seed, 20 + fruit)) / hanging.count) * TAU * 2;

        const up = between(-0.45, 0.9, roll(seed, 40 + fruit));
        const out = Math.cos(up);

        orange(
          part,
          [
            crown[0] + Math.cos(round) * out * reach[0] * 0.93,
            crown[1] + Math.sin(up) * reach[1] * 0.93,
            crown[2] + Math.sin(round) * out * reach[2] * 0.93,
          ],
          hanging.size,
          seed + 60 + fruit,
          hanging.colour(roll(seed, 90 + fruit))
        );
      }
    },
    { foot: y, height, reach: height * 0.03, stiff: 0.35 }
  );
};

/** A tea-tree: pale stems leaning apart, with soft crowns that hang. */
export const growTeaTree = (
  into: Growing,
  [x, y, z]: Vec,
  { height, seed }: { height: number; seed: number }
): void => {
  grown(
    into,
    (part) => {
      const bark = vary(TEA_BARK, roll(seed, 1), 0.06);
      const colour = leavesOf(TEA_LEAF, TEA_LEAF_PALE);
      const stems = 3;

      for (let stem = 0; stem < stems; stem += 1) {
        const round = ((stem + roll(seed, 10 + stem) * 0.7) / stems) * TAU;
        const tall = height * between(0.66, 0.9, roll(seed, 20 + stem));
        const out = tall * between(0.24, 0.4, roll(seed, 30 + stem));
        const girth = height * 0.055;

        const knee: Vec = [
          x + Math.cos(round) * out * 0.3,
          y + tall * 0.5,
          z + Math.sin(round) * out * 0.3,
        ];

        const end: Vec = [
          x + Math.cos(round) * out,
          y + tall,
          z + Math.sin(round) * out,
        ];

        beam(part, [x, y - 0.3, z], knee, [girth, girth * 0.7], bark, 4);
        beam(part, knee, end, [girth * 0.7, girth * 0.4], shade(bark, 0.95), 4);
        const size = height * between(0.22, 0.3, roll(seed, 40 + stem));
        blob(part, [end[0], end[1] + size * 0.1, end[2]], {
          colour,
          detail: 1,
          radius: [size, size * 0.56, size],
          roughness: 0.22,
          seed: seed + 3 + stem,
        });
        // A second, smaller crown hangs lower, out past the first.
        blob(
          part,
          [
            end[0] + Math.cos(round) * size * 0.8,
            end[1] - size * 0.46,
            end[2] + Math.sin(round) * size * 0.8,
          ],
          {
            colour,
            radius: [size * 0.6, size * 0.42, size * 0.6],
            roughness: 0.22,
            seed: seed + 6 + stem,
          }
        );
      }
    },
    { foot: y, height, reach: height * 0.07, stiff: 0.15 }
  );
};

export interface ShrubLook {
  /** How far it reaches from its middle, in metres. */
  size: number;
  seed: number;
  /** Its leaves, darkest and lightest. */
  leaves: readonly [Rgb, Rgb];
  /** The colour of its flower spikes, if it is in flower. */
  bloom?: Rgb;
  /** The colour of its berries, if it is in fruit. */
  berries?: Rgb;
}

/** How big a berry is, in metres, and how many a lump of a bush bears. */
const BERRY_SIZE = 0.085;
const BERRIES = 7;

/** Berries on a lump of a bush, on its top and its sides. */
const fruit = (
  part: Form,
  [x, y, z]: Vec,
  [wide, tall]: readonly [number, number],
  seed: number,
  colour: Rgb
): void => {
  for (let berry = 0; berry < BERRIES; berry += 1) {
    const about = roll(seed, 110 + berry) * TAU;
    const lean = between(0.35, 1.5, roll(seed, 120 + berry));
    const flat = Math.sin(lean);
    box(
      part,
      [
        x + Math.cos(about) * flat * wide * 0.94,
        y + Math.cos(lean) * tall * 0.94 - BERRY_SIZE / 2,
        z + Math.sin(about) * flat * wide * 0.94,
      ],
      [BERRY_SIZE, BERRY_SIZE, BERRY_SIZE],
      vary(colour, roll(seed, 130 + berry), 0.1),
      roll(seed, 140 + berry) * TAU
    );
  }
};

/** A shrub: a mound made of a few rough lumps, sometimes in flower. */
export const growShrub = (
  into: Growing,
  [x, y, z]: Vec,
  { size, seed, leaves: [dark, pale], bloom, berries }: ShrubLook
): void => {
  grown(
    into,
    (part) => {
      const lumps = 3 + Math.floor(roll(seed, 1) * 2.4);
      const colour = leavesOf(dark, pale);

      for (let lump = 0; lump < lumps; lump += 1) {
        const first = lump === 0;
        const round = ((lump + roll(seed, 10 + lump) * 0.8) / lumps) * TAU;
        const out = first ? 0 : size * between(0.4, 0.7, roll(seed, 20 + lump));

        const wide =
          size * (first ? 0.62 : between(0.34, 0.52, roll(seed, 30 + lump)));

        const tall = wide * between(0.8, 1.05, roll(seed, 40 + lump));

        const middle: Vec = [
          x + Math.cos(round) * out,
          y + tall * 0.7,
          z + Math.sin(round) * out,
        ];

        blob(part, middle, {
          colour,
          detail: first ? 1 : 0,
          radius: [wide, tall, wide],
          roughness: 0.26,
          seed: seed + 50 + lump,
        });

        if (berries) {
          fruit(part, middle, [wide, tall], seed + lump, berries);
        }

        const spikes = bloom ? 3 + Math.floor(roll(seed, 60 + lump) * 3) : 0;

        for (let spike = 0; spike < spikes; spike += 1) {
          const about = roll(seed + lump, 70 + spike) * TAU;
          const lean = between(0.1, 0.8, roll(seed + lump, 80 + spike));
          const long = size * between(0.2, 0.32, roll(seed + lump, 90 + spike));
          const flat = Math.sin(lean);

          const from: Vec = [
            middle[0] + Math.cos(about) * flat * wide * 0.86,
            middle[1] + Math.cos(lean) * tall * 0.86,
            middle[2] + Math.sin(about) * flat * wide * 0.86,
          ];

          blade(
            part,
            [
              from,
              [
                from[0] + Math.cos(about) * flat * long,
                from[1] + Math.cos(lean) * long + long * 0.4,
                from[2] + Math.sin(about) * flat * long,
              ],
            ],
            [size * 0.07, 0.5],
            vary(bloom ?? pale, roll(seed + lump, 100 + spike), 0.08)
          );
        }
      }
    },
    { foot: y, height: size * 1.1, reach: size * 0.08, stiff: 0.15 }
  );
};

/** A tuft of stiff, pointed leaves, which hardly moves at all. */
export const growAgave = (
  into: Growing,
  at: Vec,
  size: number,
  seed: number,
  colour: Rgb = AGAVE
): void => {
  grown(
    into,
    (part) => {
      agave(part, at, size, seed, colour);
    },
    { foot: at[1], height: size, reach: size * 0.035 }
  );
};

/** A low plant with broad leaves. */
export const growLeafy = (
  into: Growing,
  at: Vec,
  size: number,
  seed: number,
  colour: Rgb
): void => {
  grown(
    into,
    (part) => {
      leafy(part, at, size, seed, colour);
    },
    { foot: at[1], height: size * 0.8, reach: size * 0.14 }
  );
};

/** A fern: many narrow fronds arching out from one foot. */
export const growFern = (
  into: Growing,
  [x, y, z]: Vec,
  size: number,
  seed: number
): void => {
  grown(
    into,
    (part) => {
      const fronds = 7 + Math.floor(roll(seed, 1) * 4);

      for (let frond = 0; frond < fronds; frond += 1) {
        const round = ((frond + roll(seed, 10 + frond) * 0.7) / fronds) * TAU;
        const up = between(0.3, 0.95, roll(seed, 20 + frond));
        const reach = size * between(0.7, 1.1, roll(seed, 30 + frond));
        blade(
          part,
          [
            [x, y - 0.03, z],
            [
              x + Math.cos(round) * Math.cos(up) * reach,
              y + Math.sin(up) * reach * 0.8,
              z + Math.sin(round) * Math.cos(up) * reach,
            ],
          ],
          [size * 0.16, 0.44],
          vary(FERN, roll(seed, 40 + frond), 0.12)
        );
      }
    },
    { foot: y, height: size * 0.8, reach: size * 0.16 }
  );
};

/** A stand of reeds: thin stems, some with a dark head, that bend a lot. */
export const growReeds = (
  into: Growing,
  [x, y, z]: Vec,
  height: number,
  seed: number
): void => {
  grown(
    into,
    (part) => {
      const stems = 6 + Math.floor(roll(seed, 1) * 5);

      for (let stem = 0; stem < stems; stem += 1) {
        const round = roll(seed, 10 + stem) * TAU;
        const out = Math.sqrt(roll(seed, 20 + stem)) * height * 0.28;
        const tall = height * between(0.6, 1, roll(seed, 30 + stem));
        const lean = between(0.02, 0.2, roll(seed, 40 + stem));

        const footAt: Vec = [
          x + Math.cos(round) * out,
          y - 0.05,
          z + Math.sin(round) * out,
        ];

        const tip: Vec = [
          footAt[0] + Math.cos(round) * tall * lean,
          y + tall,
          footAt[2] + Math.sin(round) * tall * lean,
        ];

        blade(
          part,
          [footAt, tip],
          [height * 0.035, 0.4],
          vary(REED, roll(seed, 50 + stem), 0.12)
        );

        if (roll(seed, 60 + stem) < 0.4) {
          box(
            part,
            [tip[0], tip[1] - tall * 0.12, tip[2]],
            [height * 0.05, tall * 0.16, height * 0.05],
            REED_HEAD
          );
        }
      }
    },
    { foot: y, height, reach: height * 0.2 }
  );
};
