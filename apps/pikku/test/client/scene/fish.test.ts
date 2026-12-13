import { describe, expect, it } from "bun:test";

import { BufferAttribute, MeshLambertMaterial } from "three";

import { FISH_SEEN, createFish } from "../../../src/client/scene/fish.ts";
import type { Fish } from "../../../src/client/scene/fish.ts";
import { toGround } from "../../../src/client/scene/island.ts";
import type { Vec } from "../../../src/client/scene/kit.ts";
import {
  FISH_AMBER,
  FISH_AMBER_PALE,
  FISH_BLUE,
  FISH_BLUE_PALE,
  FISH_GOLD,
  FISH_GOLD_PALE,
  FISH_SILVER,
  FISH_SLATE,
  shade,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import {
  FISH_COUNT,
  SCHOOLS,
  swim,
} from "../../../src/client/scene/schools.ts";
import type { FishKind, Swimmer } from "../../../src/client/scene/schools.ts";

/** What one kind of fish looks like: its colours, and its length in metres. */
interface Look {
  back: Rgb;
  belly: Rgb;
  long: number;
}

const LOOKS: Readonly<Record<FishKind, Look>> = {
  amber: { back: FISH_AMBER, belly: FISH_AMBER_PALE, long: 0.5 },
  blue: { back: FISH_BLUE, belly: FISH_BLUE_PALE, long: 0.76 },
  gold: { back: FISH_GOLD, belly: FISH_GOLD_PALE, long: 0.38 },
  silver: { back: FISH_SLATE, belly: FISH_SILVER, long: 0.34 },
};

/** How dark the blunt end of a fish's body is beside its back, and its fins. */
const STUB = 0.9;
const FINS = 0.8;

/**
 * How many facets a fish has of each colour: the upper sides of its body and
 * its nose, its lower sides, the end its tail grows from, and its fins.
 */
const BACK_FACETS = 20;
const BELLY_FACETS = 16;
const STUB_FACETS = 4;
const FIN_FACETS = 6;
const FACETS = BACK_FACETS + BELLY_FACETS + STUB_FACETS + FIN_FACETS;
const CORNERS = FACETS * 3;

/** How far the tail swings to each side, as a share of the fish's length. */
const SWING = 0.17;

/** How solid a fish is drawn by night, from 0 to 1. */
const SEEN_BY_NIGHT = 0.45;

/** How long the fish are watched for one of them to leap, in seconds. */
const WATCHED = 300;

/** How far out a number may be once the graphics card's copy is read back. */
const ROUNDING = 1e-4;

/** The kind of every fish in the sea, school by school, as they are drawn. */
const KINDS: readonly FishKind[] = SCHOOLS.flatMap((school) =>
  Array.from({ length: school.count }, () => school.kind)
);

/** Something the fish can be drawn with: it can be seen through. */
const seeThrough = (): MeshLambertMaterial =>
  new MeshLambertMaterial({
    opacity: FISH_SEEN,
    transparent: true,
    vertexColors: true,
  });

/** A colour as the graphics card keeps it, for telling one from another. */
const kept = (colour: Rgb): string =>
  colour.map((part) => Math.fround(part)).join(",");

/** What the fish keep under a name, a row to each corner. */
const rowsOf = (fish: Fish, name: string): Vec[] => {
  const held = fish.mesh.geometry.getAttribute(name);
  const rows: Vec[] = [];

  for (let index = 0; index < held.count; index += 1) {
    rows.push([held.getX(index), held.getY(index), held.getZ(index)]);
  }

  return rows;
};

/** How many times the graphics card has been told of what is under a name. */
const toldOf = (fish: Fish, name: string): number => {
  const held = fish.mesh.geometry.getAttribute(name);

  return held instanceof BufferAttribute ? held.version : Number.NaN;
};

/** One corner of a fish as it is drawn. */
interface Corner {
  /** Where it is, in metres: east, up from the top of the water, and south. */
  at: Vec;
  /**
   * Where the fish itself has it, were the fish its kind's own size: how
   * far ahead of its middle, how far above it and how far to its side.
   */
  along: number;
  high: number;
  aside: number;
  colour: string;
  /** The way its facet faces. */
  facing: Vec;
}

/** One fish as it is drawn, and the fish in the sea that it should be. */
interface Drawn {
  kind: FishKind;
  swimmer: Swimmer;
  corners: Corner[];
}

/** A corner taken out of the sea: unturned, levelled and made full size. */
const cornerOf = (
  [at, colour, facing]: readonly [Vec, Rgb, Vec],
  { at: where, heading, lift, pitch, size }: Swimmer
): Corner => {
  const spot = toGround(where);
  const east = at[0] - spot.x;
  const south = at[2] - spot.z;
  const ahead = east * Math.cos(heading) + south * Math.sin(heading);
  const up = at[1] - lift;

  return {
    along: (ahead * Math.cos(pitch) + up * Math.sin(pitch)) / size,
    aside: (south * Math.cos(heading) - east * Math.sin(heading)) / size,
    at,
    colour: kept(colour),
    facing,
    high: (up * Math.cos(pitch) - ahead * Math.sin(pitch)) / size,
  };
};

/**
 * The fish as the mesh has them, each beside the swimmer it should be. The
 * first swimmers given are the first fish drawn, and only they are read.
 */
const drawnBy = (fish: Fish, swimmers: readonly Swimmer[]): Drawn[] => {
  const places = fish.mesh.geometry.getAttribute("position");
  const colours = fish.mesh.geometry.getAttribute("color");
  const facings = fish.mesh.geometry.getAttribute("normal");

  return swimmers.flatMap((swimmer, index) => {
    const kind = KINDS[index];

    const corners = Array.from({ length: CORNERS }, (_, corner) => {
      const row = index * CORNERS + corner;

      return cornerOf(
        [
          [places.getX(row), places.getY(row), places.getZ(row)],
          [colours.getX(row), colours.getY(row), colours.getZ(row)],
          [facings.getX(row), facings.getY(row), facings.getZ(row)],
        ],
        swimmer
      );
    });

    return kind ? [{ corners, kind, swimmer }] : [];
  });
};

/** One fish of them all, by where it comes among them. */
const pick = (drawn: readonly Drawn[], index: number): Drawn => {
  const one = drawn[index];

  if (!one) {
    throw new RangeError(`There is no fish ${index} among them.`);
  }

  return one;
};

/** The three corners of one facet. */
type Facet = readonly [Corner, Corner, Corner];

const facetsOf = ({ corners }: Drawn): Facet[] => {
  const facets: Facet[] = [];

  for (let first = 0; first + 2 < corners.length; first += 3) {
    const [a, b, c] = corners.slice(first, first + 3);

    if (a && b && c) {
      facets.push([a, b, c]);
    }
  }

  return facets;
};

/** A fish's facets of one of its colours, by the first corner of each. */
const paintedIn = (one: Drawn, colour: Rgb): Facet[] =>
  facetsOf(one).filter(([first]) => first.colour === kept(colour));

/**
 * The corners of a fish at one stretch of it, given as a share of its length
 * ahead of its middle: its nose is half ahead, and its tail's tips half behind.
 */
const cornersAt = ({ corners, kind }: Drawn, share: number): Corner[] =>
  corners.filter(
    ({ along }) => Math.abs(along - share * LOOKS[kind].long) < ROUNDING
  );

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

/** How far to its side one stretch of a fish is, its corners taken together. */
const asideAt = (one: Drawn, share: number): number =>
  spanOf(cornersAt(one, share).map(({ aside }) => aside)).mean;

/**
 * Whether a fish is drawn where it swims: its nose dead ahead of the spot,
 * half its length on, and the tips of its tail as far behind, one up and
 * one down.
 */
const isWhereItSwims = (one: Drawn): boolean => {
  const { back } = LOOKS[one.kind];
  const nose = cornersAt(one, 0.5);
  const tips = cornersAt(one, -0.5);

  return (
    nose.some(({ colour }) => colour === kept(back)) &&
    tips.some(({ colour }) => colour === kept(shade(back, FINS))) &&
    Math.abs(spanOf(nose.map(({ high }) => high)).mean) < ROUNDING &&
    Math.abs(spanOf(nose.map(({ aside }) => aside)).mean) < ROUNDING &&
    Math.abs(spanOf(tips.map(({ high }) => high)).mean) < ROUNDING
  );
};

/** The fish that are not drawn where a moment in the sea has them. */
const astray = (fish: Fish, swimmers: readonly Swimmer[]): Drawn[] =>
  drawnBy(fish, swimmers).filter((one) => !isWhereItSwims(one));

/** A fish's colours, facet by facet, in an order of their own. */
const paintOf = (one: Drawn): string =>
  facetsOf(one)
    .map(([first]) => first.colour)
    .toSorted()
    .join(" ");

/** The colours a fish of a kind should be, set out the same way. */
const paintFor = (kind: FishKind): string => {
  const { back, belly } = LOOKS[kind];

  return [
    ...Array.from({ length: BACK_FACETS }, () => kept(back)),
    ...Array.from({ length: BELLY_FACETS }, () => kept(belly)),
    ...Array.from({ length: STUB_FACETS }, () => kept(shade(back, STUB))),
    ...Array.from({ length: FIN_FACETS }, () => kept(shade(back, FINS))),
  ]
    .toSorted()
    .join(" ");
};

/** Whether the highest of a fish is a fin, standing clear of its back. */
const hasFinOnItsBack = (one: Drawn): boolean => {
  const { back } = LOOKS[one.kind];

  const body = spanOf(
    paintedIn(one, back).flatMap((facet) => facet.map(({ high }) => high))
  );

  const fins = spanOf(
    paintedIn(one, shade(back, FINS)).flatMap((facet) =>
      facet.map(({ high }) => high)
    )
  );

  return fins.most > body.most * 1.5;
};

/** Whether the last of a fish is its tail, one blade up and one down. */
const hasForkedTail = (one: Drawn): boolean => {
  const tips = cornersAt(one, -0.5);
  const body = spanOf(cornersAt(one, 0.12).map(({ high }) => high));

  return (
    tips.every(
      ({ colour }) => colour === kept(shade(LOOKS[one.kind].back, FINS))
    ) &&
    tips.some(({ high }) => high > body.most) &&
    tips.some(({ high }) => high < body.least)
  );
};

const sameSpot = (one: Corner, other: Corner): boolean =>
  one.at[0] === other.at[0] &&
  one.at[1] === other.at[1] &&
  one.at[2] === other.at[2];

/** Whether two facets are one flat piece, seen from either of its sides. */
const areTwoSides = (one: Facet, other: Facet): boolean =>
  sameSpot(one[0], other[0]) &&
  sameSpot(one[1], other[2]) &&
  sameSpot(one[2], other[1]) &&
  Math.hypot(
    one[0].facing[0] + other[0].facing[0],
    one[0].facing[1] + other[0].facing[1],
    one[0].facing[2] + other[0].facing[2]
  ) < ROUNDING;

/** Whether a fish's fins are each two facets, back to back. */
const hasFinsOfTwoSides = (one: Drawn): boolean => {
  const fins = paintedIn(one, shade(LOOKS[one.kind].back, FINS));

  return (
    fins.length === FIN_FACETS &&
    fins.every((fin, index) => {
      const other = fins[index % 2 === 0 ? index + 1 : index - 1];

      return other !== undefined && areTwoSides(fin, other);
    })
  );
};

/** The way from one corner of a facet to another, in metres. */
const edge = (from: Corner, to: Corner): Vec => [
  to.at[0] - from.at[0],
  to.at[1] - from.at[1],
  to.at[2] - from.at[2],
];

/**
 * How far a facet's facing is from the way it lies: square to it, out of
 * the side its corners go anticlockwise round, and the same at each corner.
 */
const askew = ([a, b, c]: Facet): number => {
  const [ux, uy, uz] = edge(a, b);
  const [vx, vy, vz] = edge(a, c);
  const lies = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  const length = Math.hypot(...lies);

  return Math.max(
    ...[a, b, c].map(({ facing }) =>
      Math.hypot(
        ...facing.map((part, axis) => part - (lies[axis] ?? 0) / length)
      )
    )
  );
};

/** How often a swimming fish is looked at, in seconds. */
const GLANCE = 0.01;

/**
 * How far to its side a fish has its nose, the thick of its body and the
 * tips of its tail, glance by glance, and how long it is.
 */
interface Bend {
  noses: number[];
  middles: number[];
  tails: number[];
  long: number;
}

/** How the first fish in the sea bends over a second of swimming. */
const bendOfTheFirst = (): Bend => {
  const fish = createFish(seeThrough());
  const bend: Bend = { long: 0, middles: [], noses: [], tails: [] };

  for (let glance = 0; glance < 1 / GLANCE; glance += 1) {
    const seconds = glance * GLANCE;
    fish.update(seconds, 0);

    for (const one of drawnBy(fish, swim(seconds).slice(0, 1))) {
      bend.long = LOOKS[one.kind].long;
      bend.noses.push(asideAt(one, 0.5));
      bend.middles.push(asideAt(one, 0.12));
      bend.tails.push(asideAt(one, -0.5));
    }
  }

  return bend;
};

/** The first moment a fish is seen doing something, and which fish it is. */
interface Sighting {
  seconds: number;
  index: number;
}

const firstSeen = (doing: (swimmer: Swimmer) => boolean): Sighting => {
  for (let seconds = 0; seconds < WATCHED; seconds += 0.1) {
    const index = swim(seconds).findIndex((swimmer) => doing(swimmer));

    if (index !== -1) {
      return { index, seconds };
    }
  }

  throw new Error("No fish did that in all the time they were watched.");
};

/** How high over the water a fish's nose, its tail and the lowest of it are. */
interface Caught {
  nose: number;
  tail: number;
  lowest: number;
}

/** The first fish seen doing something, as it is drawn at that moment. */
const caught = (doing: (swimmer: Swimmer) => boolean): Caught => {
  const { index, seconds } = firstSeen(doing);
  const fish = createFish(seeThrough());
  fish.update(seconds, 0);
  const one = pick(drawnBy(fish, swim(seconds)), index);

  return {
    lowest: spanOf(one.corners.map(({ at }) => at[1])).least,
    nose: spanOf(cornersAt(one, 0.5).map(({ at }) => at[1])).mean,
    tail: spanOf(cornersAt(one, -0.5).map(({ at }) => at[1])).mean,
  };
};

describe("the fish as they are drawn", () => {
  const material = new MeshLambertMaterial({
    transparent: true,
    vertexColors: true,
  });

  const fish = createFish(material);
  const drawn = drawnBy(fish, swim(0));
  const level = drawn.filter(({ swimmer }) => swimmer.pitch === 0);

  it("are every fish in the sea in one mesh, forty-six facets to each", () => {
    expect(drawn).toHaveLength(FISH_COUNT);
    expect(rowsOf(fish, "position")).toHaveLength(FISH_COUNT * CORNERS);
    expect(rowsOf(fish, "normal")).toHaveLength(FISH_COUNT * CORNERS);
    expect(rowsOf(fish, "color")).toHaveLength(FISH_COUNT * CORNERS);
    expect(fish.mesh.material).toBe(material);
  });

  it("are drawn after the sea and before the rain, wherever the camera looks", () => {
    expect(fish.mesh.renderOrder).toBeGreaterThan(1);
    expect(fish.mesh.renderOrder).toBeLessThan(2);
    expect(fish.mesh.frustumCulled).toBeFalsy();
    expect(fish.mesh.castShadow).toBeTruthy();
  });

  it("start out where each of them swims as the clock starts, seen as by day", () => {
    // They were given something solid to be drawn with, and have thinned it.
    expect(astray(fish, swim(0))).toHaveLength(0);
    expect(material.opacity).toBe(FISH_SEEN);
  });

  it("are their kind's colours: a back, a belly, a darker end and darker fins", () => {
    const mottled = drawn.flatMap((one) =>
      facetsOf(one).filter(
        ([a, b, c]) => a.colour !== b.colour || a.colour !== c.colour
      )
    );

    const miscoloured = drawn.filter(
      (one) => paintOf(one) !== paintFor(one.kind)
    );

    expect(new Set(drawn.map((one) => paintOf(one))).size).toBe(4);
    expect(mottled).toHaveLength(0);
    expect(miscoloured).toHaveLength(0);
  });

  it("are dark along the back and pale under the belly", () => {
    const backs = level.flatMap((one) => paintedIn(one, LOOKS[one.kind].back));

    const bellies = level.flatMap((one) =>
      paintedIn(one, LOOKS[one.kind].belly)
    );

    expect(level.length).toBeGreaterThan(100);
    expect(backs).toHaveLength(level.length * BACK_FACETS);
    expect(backs.filter(([{ facing }]) => facing[1] < -0.05)).toHaveLength(0);
    expect(bellies).toHaveLength(level.length * BELLY_FACETS);
    expect(bellies.filter(([{ facing }]) => facing[1] > -0.2)).toHaveLength(0);
  });

  it("carry a fin on the back and a forked tail behind", () => {
    expect(drawn.filter((one) => hasFinOnItsBack(one))).toHaveLength(
      FISH_COUNT
    );
    expect(drawn.filter((one) => hasForkedTail(one))).toHaveLength(FISH_COUNT);
  });

  it("show each fin and each blade of the tail from both of its sides", () => {
    expect(drawn.filter((one) => hasFinsOfTwoSides(one))).toHaveLength(
      FISH_COUNT
    );
  });
});

describe("the fish through the day", () => {
  it("swim on with the clock, each where its school has it by then", () => {
    const fish = createFish(seeThrough());
    const began = rowsOf(fish, "position");
    fish.update(30, 0);
    const later = astray(fish, swim(30));
    const left = astray(fish, swim(0));
    fish.update(0, 0);

    expect(later).toHaveLength(0);
    expect(left).toHaveLength(FISH_COUNT);
    // Nothing is kept from one moment to the next, so they can be put back.
    expect(rowsOf(fish, "position")).toStrictEqual(began);
  });

  it("lie nose to tail along the way each is headed, even in a leap", () => {
    const { index, seconds } = firstSeen(({ pitch }) => pitch > 0.8);
    const fish = createFish(seeThrough());
    fish.update(seconds, 0);
    const drawn = drawnBy(fish, swim(seconds));

    expect(pick(drawn, index).swimmer.pitch).not.toBe(0);
    expect(drawn.filter(({ swimmer }) => swimmer.pitch === 0)).not.toHaveLength(
      0
    );
    expect(drawn.filter((one) => !isWhereItSwims(one))).toHaveLength(0);
  });

  it("leap nose first out of the water, and go back into it nose down", () => {
    const rising = caught(({ pitch }) => pitch > 0.8);
    const clear = caught(({ lift }) => lift > 0.3);
    const falling = caught(({ pitch }) => pitch < -0.8);

    expect(rising.nose - rising.tail).toBeGreaterThan(0.2);
    expect(clear.lowest).toBeGreaterThan(0);
    expect(falling.tail - falling.nose).toBeGreaterThan(0.2);
  });

  it("bend as they swim, the tail swinging wide and the nose not at all", () => {
    const { long, middles, noses, tails } = bendOfTheFirst();
    const nose = spanOf(noses);
    const middle = spanOf(middles);
    const tail = spanOf(tails);

    expect(nose.most - nose.least).toBeLessThan(ROUNDING);
    expect(tail.most).toBeCloseTo(SWING * long, 3);
    expect(tail.least).toBeCloseTo(-SWING * long, 3);
    expect(middle.most - middle.least).toBeGreaterThan((SWING * long) / 10);
    expect(middle.most - middle.least).toBeLessThan(SWING * long);
  });

  it("send each beat down the body as a wave, the tail after the middle", () => {
    const { middles, tails } = bendOfTheFirst();
    const { most } = spanOf(middles);

    // The first few glances are left out, to have some before the one found.
    const lead = 4;
    const widest = tails.indexOf(spanOf(tails.slice(lead)).most, lead);

    // When the tail is furthest out, the middle has been and is coming back.
    expect(middles[widest]).toBeLessThan(most / 2);
    expect(middles[widest]).toBeGreaterThan(-most / 2);
    expect(middles[widest - lead]).toBeGreaterThan(most / 2);
  });

  it("face every facet the way it lies, once it has been moved", () => {
    const fish = createFish(seeThrough());
    fish.update(77.7, 0.3, 0.4);

    const facets = drawnBy(fish, swim(77.7, 0.4)).flatMap((one) =>
      facetsOf(one)
    );

    expect(facets).toHaveLength(FISH_COUNT * FACETS);
    expect(facets.filter((facet) => askew(facet) > ROUNDING)).toHaveLength(0);
  });

  it("go in and out with the tide, and keep to the middle of it unless told", () => {
    const fish = createFish(seeThrough());
    fish.update(12, 0, -1);
    const ebbed = astray(fish, swim(12, -1));
    const left = astray(fish, swim(12));
    fish.update(12, 0);

    expect(ebbed).toHaveLength(0);
    expect(left).toHaveLength(FISH_COUNT);
    expect(astray(fish, swim(12))).toHaveLength(0);
  });

  it("are seen through a little by day, and more as it gets dark", () => {
    const material = seeThrough();
    const fish = createFish(material);

    const seen = [0, 0.5, 1].map((dark) => {
      fish.update(60, dark);

      return material.opacity;
    });

    expect(seen[0]).toBe(FISH_SEEN);
    expect(seen[1]).toBeCloseTo((FISH_SEEN + SEEN_BY_NIGHT) / 2, 10);
    expect(seen[2]).toBeCloseTo(SEEN_BY_NIGHT, 10);
  });

  it("tell the graphics card each time they have moved, and never of their colours", () => {
    const fish = createFish(seeThrough());
    const painted = rowsOf(fish, "color");
    const names = ["position", "normal", "color"];
    const built = names.map((name) => toldOf(fish, name));
    fish.update(5, 0);
    fish.update(6, 0.5, 0.3);

    expect(built).toStrictEqual([1, 1, 0]);
    expect(names.map((name) => toldOf(fish, name))).toStrictEqual([3, 3, 0]);
    expect(rowsOf(fish, "color")).toStrictEqual(painted);
  });
});
