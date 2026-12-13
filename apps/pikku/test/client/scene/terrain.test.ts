import { describe, expect, it } from "bun:test";

import type { BufferGeometry } from "three";

import {
  TIDE_REACH,
  coveShare,
  createGround,
  nearestOnTracks,
  trackShare,
} from "../../../src/client/scene/ground.ts";
import { toMap } from "../../../src/client/scene/island.ts";
import type { Vec } from "../../../src/client/scene/kit.ts";
import { lushAt, wetAt } from "../../../src/client/scene/meadow.ts";
import {
  SAND,
  SAND_WET,
  SEABED,
  SEABED_DEEP,
  STONE,
  STONE_FACE,
  TRACK,
  blend,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { buildTerrain } from "../../../src/client/scene/terrain.ts";

/** How far down the seabed has lost the last of its sandy colour, in metres. */
const ALL_DEEP = TIDE_REACH + 3.4;

/** How far up the ground has dried out from the wash of the highest tide. */
const ALL_DRY = TIDE_REACH + 0.22;

/** How much lighter or darker a facet may be: under the sea, and out of it. */
const NUDGE_UNDER = 0.05;
const NUDGE = 0.06;

/** Ground no steeper than this is level, from 0 for flat to 1 for sheer. */
const LEVEL = 0.05;

/** Ground this steep holds no soil at all. */
const TOO_STEEP = 0.28;

/** Ground no steeper than this holds all the soil it would on the flat. */
const HOLDS_SOIL = 0.08;

/** How far out a number may be once the graphics card's copy is read back. */
const ROUNDING = 1e-6;

/** What a mesh keeps under a name, a row to each corner. */
const rowsOf = (geometry: BufferGeometry, name: string): Vec[] => {
  const held = geometry.getAttribute(name);
  const rows: Vec[] = [];

  for (let index = 0; index < held.count; index += 1) {
    rows.push([held.getX(index), held.getY(index), held.getZ(index)]);
  }

  return rows;
};

const same = (one: Vec, other: Vec): boolean =>
  one[0] === other[0] && one[1] === other[1] && one[2] === other[2];

/** One facet of the ground as it is drawn. */
interface Facet {
  /** Its middle, in metres: east, up from the middle of the tide, and south. */
  at: Vec;
  colour: Rgb;
  /** Whether its corners are all one colour and all face one way. */
  flat: boolean;
  /** How steep it is, from 0 for level to 1 for sheer. */
  steep: number;
  /** Whether it faces the sky, and not the earth under it. */
  up: boolean;
}

const facetsOf = (geometry: BufferGeometry): Facet[] => {
  const corners = rowsOf(geometry, "position");
  const colours = rowsOf(geometry, "color");
  const facings = rowsOf(geometry, "normal");
  const facets: Facet[] = [];

  for (let first = 0; first + 2 < corners.length; first += 3) {
    const [a, b, c] = corners.slice(first, first + 3);
    const [colour, ...otherColours] = colours.slice(first, first + 3);
    const [facing, ...otherFacings] = facings.slice(first, first + 3);

    if (a && b && c && colour && facing) {
      facets.push({
        at: [
          (a[0] + b[0] + c[0]) / 3,
          (a[1] + b[1] + c[1]) / 3,
          (a[2] + b[2] + c[2]) / 3,
        ],
        colour,
        flat:
          otherColours.every((other) => same(other, colour)) &&
          otherFacings.every((other) => same(other, facing)),
        steep: 1 - Math.abs(facing[1]),
        up: facing[1] > 0,
      });
    }
  }

  return facets;
};

/** Whether a colour is another made a little lighter or darker, or itself. */
const isShadeOf = (
  [red, green, blue]: Rgb,
  of: Rgb,
  within: number
): boolean => {
  const by = red / of[0];

  return (
    Math.abs(by - 1) <= within + ROUNDING &&
    Math.abs(green - of[1] * by) < ROUNDING &&
    Math.abs(blue - of[2] * by) < ROUNDING
  );
};

/**
 * How far from one colour towards another a colour is, from 0 to 1, whatever
 * shade it has been given: a shade keeps the balance of its blue to its red.
 */
const towards = ([red, , blue]: Rgb, from: Rgb, to: Rgb): number => {
  const balance = blue / red;

  return (
    (balance * from[0] - from[2]) /
    (to[2] - from[2] - balance * (to[0] - from[0]))
  );
};

/** How green a colour is beside how red, which no shade of it changes. */
const greenOf = ({ colour: [red, green] }: Facet): number => green / red;

/** The least and the most of a row of numbers, and what they come to each. */
interface Span {
  least: number;
  mean: number;
  most: number;
}

const spanOf = (numbers: readonly number[]): Span => {
  let least = Number.POSITIVE_INFINITY;
  let most = Number.NEGATIVE_INFINITY;
  let sum = 0;

  for (const number of numbers) {
    least = Math.min(least, number);
    most = Math.max(most, number);
    sum += number;
  }

  return { least, mean: sum / numbers.length, most };
};

/** How far a row of numbers ever falls back, when it should only rise. */
const fallsBack = (numbers: readonly number[]): number => {
  let highest = Number.NEGATIVE_INFINITY;
  let furthest = 0;

  for (const number of numbers) {
    furthest = Math.max(furthest, highest - number);
    highest = Math.max(highest, number);
  }

  return furthest;
};

/** Facets from the lowest of them to the highest. */
const lowestFirst = (facets: readonly Facet[]): Facet[] =>
  facets.toSorted((one, other) => one.at[1] - other.at[1]);

const ground = createGround();
const terrain = buildTerrain(ground);
const FACETS = facetsOf(terrain);

/** The seabed, from the deepest of it up to the lowest tide. */
const DEEP = FACETS.filter(({ at }) => at[1] < -ALL_DEEP);

const SHELVING = FACETS.filter(
  ({ at }) => at[1] >= -ALL_DEEP && at[1] < -TIDE_REACH
);

/** The shore from the lowest tide to the middle one, and from there on up. */
const LOWER_SHORE = FACETS.filter(
  ({ at }) => at[1] >= -TIDE_REACH && at[1] < 0
);

const UPPER_SHORE = FACETS.filter(
  ({ at }) => at[1] >= 0 && at[1] <= TIDE_REACH
);

/** A facet of the land, and what the land is like where it lies. */
interface Land extends Facet {
  /** How much it belongs to the Cove, and to a track, from 0 to 1. */
  cove: number;
  track: number;
  /** How much grows there, and how well watered it is, from 0 to 1. */
  lush: number;
  wet: number;
}

const landOf = (facet: Facet): Land => {
  const point = toMap(facet.at[0], facet.at[2]);

  return {
    ...facet,
    cove: coveShare(point),
    lush: lushAt(point),
    track: trackShare(nearestOnTracks(point).distance),
    wet: wetAt(point),
  };
};

/** The land the sea never darkens, and the strip over the tide that it does. */
const DRY = FACETS.filter(({ at }) => at[1] > ALL_DRY).map((facet) =>
  landOf(facet)
);

const DRYING = FACETS.filter(
  ({ at }) => at[1] > TIDE_REACH && at[1] <= ALL_DRY
).map((facet) => landOf(facet));

/** Whether a facet is level limestone, with no sand, track or grass on it. */
const isBareStone = ({ cove, lush, steep, track }: Land): boolean =>
  cove === 0 && track === 0 && lush === 0 && steep <= LEVEL;

describe("the island's ground as it is drawn", () => {
  it("is a facet for every triangle of the ground, corner for corner", () => {
    const drawn = rowsOf(terrain, "position");

    const moved = ground.triangles
      .flat()
      .filter(
        ({ x, y, z }, index) =>
          !same(
            [Math.fround(x), Math.fround(y), Math.fround(z)],
            drawn[index] ?? [Number.NaN, Number.NaN, Number.NaN]
          )
      );

    expect(drawn).toHaveLength(ground.triangles.length * 3);
    expect(FACETS).toHaveLength(ground.triangles.length);
    expect(moved).toHaveLength(0);
  });

  it("gives each facet one flat colour, and one way to face", () => {
    expect(FACETS.filter(({ flat }) => !flat)).toHaveLength(0);
  });

  it("faces the sky everywhere, from the hilltop down to the seabed", () => {
    expect(FACETS.length).toBeGreaterThan(40_000);
    expect(FACETS.filter(({ up }) => !up)).toHaveLength(0);
  });

  it("reaches as far as the ground does, for telling when it is in sight", () => {
    const reach = terrain.boundingSphere;
    const corner = ground.triangles[0]?.[0];

    const out = Math.hypot(
      (corner?.x ?? 0) - (reach?.center.x ?? 0),
      (corner?.y ?? 0) - (reach?.center.y ?? 0),
      (corner?.z ?? 0) - (reach?.center.z ?? 0)
    );

    // The first corner of the ground is the far north-west of the seabed.
    expect(out).toBeGreaterThan(150);
    expect(reach?.radius).toBeCloseTo(out, 3);
  });

  it("is the same every time it is built, facet for facet", () => {
    const again = facetsOf(buildTerrain(ground));

    const changed = again.filter(
      ({ colour }, index) => !same(colour, FACETS[index]?.colour ?? [0, 0, 0])
    );

    expect(again).toHaveLength(FACETS.length);
    expect(changed).toHaveLength(0);
  });
});

describe("the colour of the seabed", () => {
  it("is the deep sea's own where the bed is deepest", () => {
    const paler = DEEP.filter(
      ({ colour }) => !isShadeOf(colour, SEABED_DEEP, NUDGE_UNDER)
    );

    expect(DEEP.length).toBeGreaterThan(20_000);
    expect(paler).toHaveLength(0);
  });

  it("is nudged lighter or darker facet by facet, so that they tell apart", () => {
    const shades = DEEP.map(({ colour }) => colour[0] / SEABED_DEEP[0]);
    const { least, most } = spanOf(shades);

    expect(least).toBeGreaterThanOrEqual(1 - NUDGE_UNDER - ROUNDING);
    expect(most).toBeLessThanOrEqual(1 + NUDGE_UNDER + ROUNDING);
    expect(most - least).toBeGreaterThan(NUDGE_UNDER * 1.9);
    expect(new Set(shades).size).toBeGreaterThan(DEEP.length * 0.9);
  });

  it("pales from the deep sea's colour to sand as the bed comes up", () => {
    const rising = lowestFirst(SHELVING);

    const sandy = rising.map(({ colour }) =>
      towards(colour, SEABED_DEEP, SEABED)
    );

    const neither = rising.filter(
      ({ colour }, index) =>
        !isShadeOf(
          colour,
          blend(SEABED_DEEP, SEABED, sandy[index] ?? 0),
          NUDGE_UNDER
        )
    );

    expect(rising.length).toBeGreaterThan(4000);
    expect(neither).toHaveLength(0);
    expect(sandy.at(0)).toBeCloseTo(0, 3);
    expect(sandy.at(-1)).toBeCloseTo(1, 3);
    expect(fallsBack(sandy)).toBeLessThan(ROUNDING);
  });

  it("is half sand and half sea half way down to where the sand gives out", () => {
    const rising = lowestFirst(SHELVING);
    const halfWay = -(TIDE_REACH + ALL_DEEP) / 2;
    const middle = rising.find(({ at }) => at[1] >= halfWay);

    expect(middle?.at[1]).toBeCloseTo(halfWay, 2);
    expect(towards(middle?.colour ?? SEABED, SEABED_DEEP, SEABED)).toBeCloseTo(
      0.5,
      2
    );
  });
});

describe("the colour of the shore", () => {
  it("comes up out of the seabed's colour into wet sand by the middle tide", () => {
    const rising = lowestFirst(LOWER_SHORE);
    const wet = rising.map(({ colour }) => towards(colour, SEABED, SAND_WET));

    const neither = rising.filter(
      ({ colour }, index) =>
        !isShadeOf(colour, blend(SEABED, SAND_WET, wet[index] ?? 0), NUDGE)
    );

    expect(rising.length).toBeGreaterThan(400);
    expect(neither).toHaveLength(0);
    expect(wet.at(0)).toBeCloseTo(0, 2);
    expect(wet.at(-1)).toBeCloseTo(1, 2);
    expect(fallsBack(wet)).toBeLessThan(ROUNDING);
  });

  it("is as dark as the wash leaves it, as high as the highest tide", () => {
    const dried = UPPER_SHORE.filter(
      ({ colour }) => !isShadeOf(colour, SAND_WET, NUDGE)
    );

    expect(UPPER_SHORE.length).toBeGreaterThan(400);
    expect(dried).toHaveLength(0);
  });

  it("dries out to the stone's own colour a hand or two above the tide", () => {
    const rising = lowestFirst(DRYING.filter((facet) => isBareStone(facet)));
    const dry = rising.map(({ colour }) => towards(colour, SAND_WET, STONE));
    const { least, most } = spanOf(dry);

    const neither = rising.filter(
      ({ colour }, index) =>
        !isShadeOf(colour, blend(SAND_WET, STONE, dry[index] ?? 0), NUDGE)
    );

    expect(rising.length).toBeGreaterThan(50);
    expect(neither).toHaveLength(0);
    expect(least).toBeGreaterThan(0);
    expect(most).toBeLessThan(1);
    expect(fallsBack(dry)).toBeLessThan(ROUNDING);
  });
});

describe("the colour of the dry land", () => {
  it("is pale limestone where it is level and nothing grows", () => {
    const bare = DRY.filter((facet) => isBareStone(facet));
    const other = bare.filter(({ colour }) => !isShadeOf(colour, STONE, NUDGE));

    expect(bare.length).toBeGreaterThan(400);
    expect(other).toHaveLength(0);
  });

  it("is sand in the Cove", () => {
    const beach = DRY.filter(
      ({ cove, lush, steep, track }) =>
        cove === 1 && track === 0 && lush === 0 && steep <= LEVEL
    );

    const other = beach.filter(({ colour }) => !isShadeOf(colour, SAND, NUDGE));

    expect(beach.length).toBeGreaterThan(30);
    expect(other).toHaveLength(0);
  });

  it("is worn paler along a track, four parts track to one of stone", () => {
    const worn = DRY.filter(
      ({ cove, lush, steep, track }) =>
        cove === 0 && track === 1 && lush === 0 && steep <= LEVEL
    );

    const other = worn.filter(
      ({ colour }) => !isShadeOf(colour, blend(STONE, TRACK, 0.8), NUDGE)
    );

    expect(worn.length).toBeGreaterThan(400);
    expect(other).toHaveLength(0);
  });

  it("is bare rock face where it is steep, though grass grows all about", () => {
    const sheer = DRY.filter(
      ({ cove, lush, steep, track }) =>
        cove === 0 && track === 0 && lush > 0 && steep >= TOO_STEEP
    );

    const face = sheer.map(({ colour }) => towards(colour, STONE, STONE_FACE));
    const { least, most } = spanOf(face);

    const grassy = sheer.filter(
      ({ colour }, index) =>
        !isShadeOf(colour, blend(STONE, STONE_FACE, face[index] ?? 0), NUDGE)
    );

    expect(sheer.length).toBeGreaterThan(10);
    expect(least).toBeGreaterThan(0.85);
    expect(most).toBeLessThanOrEqual(1 + ROUNDING);
    expect(grassy).toHaveLength(0);
  });

  it("is green where the grass is thick, and greener still by the water", () => {
    const open = DRY.filter(
      ({ cove, steep, track }) =>
        cove === 0 && track === 0 && steep <= HOLDS_SOIL
    );

    const bare = spanOf(
      open.filter(({ lush }) => lush === 0).map((facet) => greenOf(facet))
    );

    const thick = open.filter(({ lush }) => lush > 0.9);
    const parched = thick.filter(({ wet }) => wet === 0);
    const watered = thick.filter(({ wet }) => wet > 0.8);
    const dried = spanOf(parched.map((facet) => greenOf(facet)));
    const fresh = spanOf(watered.map((facet) => greenOf(facet)));

    expect(parched.length).toBeGreaterThan(1000);
    expect(watered.length).toBeGreaterThan(300);
    expect(dried.least).toBeGreaterThan(bare.most + 0.05);
    expect(fresh.least).toBeGreaterThan(dried.mean + 0.1);
  });
});
