import { describe, expect, it } from "bun:test";

import {
  Color,
  DoubleSide,
  Matrix4,
  Quaternion,
  ShaderLib,
  Vector3,
} from "three";
import type { InstancedMesh } from "three";

import {
  grassMaterial,
  growGrass,
  tuftsOn,
} from "../../../src/client/scene/grass.ts";
import type { Tuft } from "../../../src/client/scene/grass.ts";
import { createGround } from "../../../src/client/scene/ground.ts";
import { toGround } from "../../../src/client/scene/island.ts";
import { TAU } from "../../../src/client/scene/maths.ts";
import {
  BROOM,
  DAISY,
  LAVENDER,
  POPPY,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { compiled } from "./compiled.ts";

/** How tall a tuft stands, shortest and tallest, in metres. */
const SHORTEST = 0.2;
const TALLEST = 0.44;

/** How far under the ground a tuft's foot is, so that none of it floats. */
const SUNK = 0.02;

/** How far up a tuft its flower opens, as a share of its height. */
const OPENS_AT = 0.92;

/** How far out a number may be once the graphics card's copy is read back. */
const ROUNDING = 1e-4;

/** One of a mesh's many: where it stands, how big it is and how it is turned. */
interface Placed {
  at: Vector3;
  size: Vector3;
  /** How far round it is turned about the upright, from 0 up to a whole turn. */
  turn: number;
}

const placedIn = (mesh: InstancedMesh): Placed[] => {
  const matrix = new Matrix4();
  const found: Placed[] = [];

  for (let index = 0; index < mesh.count; index += 1) {
    const at = new Vector3();
    const size = new Vector3();
    const turned = new Quaternion();
    mesh.getMatrixAt(index, matrix);
    matrix.decompose(at, turned, size);
    const turn = 2 * Math.atan2(turned.y, turned.w);
    found.push({ at, size, turn: ((turn % TAU) + TAU) % TAU });
  }

  return found;
};

/** The colour each of a mesh's many is given. */
const coloursIn = (mesh: InstancedMesh): Rgb[] => {
  const colour = new Color();
  const found: Rgb[] = [];

  for (let index = 0; index < mesh.count; index += 1) {
    mesh.getColorAt(index, colour);
    found.push([colour.r, colour.g, colour.b]);
  }

  return found;
};

/** What the one form a mesh draws keeps under a name, a row to each corner. */
const cornersOf = (mesh: InstancedMesh, name: string): number[][] => {
  const kept = mesh.geometry.getAttribute(name);
  const rows: number[][] = [];

  for (let corner = 0; corner < kept.count; corner += 1) {
    const row: number[] = [];

    for (let part = 0; part < kept.itemSize; part += 1) {
      row.push(kept.getComponent(corner, part));
    }

    rows.push(row);
  }

  return rows;
};

/** Every third corner of a form from one on: the same corner of each facet. */
const everyThird = (rows: readonly number[][], from: number): number[][] =>
  rows.filter((_, index) => index % 3 === from);

/** How far a corner is from the upright through the middle of its form. */
const outFromMiddle = ([x = 0, , z = 0]: readonly number[]): number =>
  Math.hypot(x, z);

const mean = (numbers: readonly number[]): number => {
  let sum = 0;

  for (const number of numbers) {
    sum += number;
  }

  return sum / numbers.length;
};

const ground = createGround();
const material = grassMaterial();
const tufts = tuftsOn();
const grass = growGrass(ground, material, 1);

/** A tuft as it grows on the map, and as it is drawn. */
interface Grown {
  tuft: Tuft;
  drawn: Placed;
  colour: Rgb;
}

const drawnTufts = placedIn(grass.tufts);
const tuftColours = coloursIn(grass.tufts);

const grown: Grown[] = tufts.flatMap((tuft, index) => {
  const drawn = drawnTufts[index];
  const colour = tuftColours[index];

  return drawn && colour ? [{ colour, drawn, tuft }] : [];
});

/** How far a tuft is drawn from where it grows, in metres. */
const adrift = ({ drawn, tuft }: Grown): number => {
  const spot = toGround(tuft);
  const foot = ground.heightAt(spot.x, spot.z) - SUNK;

  return Math.max(
    Math.hypot(drawn.at.x - spot.x, drawn.at.z - spot.z),
    Math.abs(drawn.at.y - foot)
  );
};

/** How much greener than it is red a tuft is. */
const greenOf = ({ colour: [red, green] }: Grown): number => green - red;

/** A flower head as it is drawn, and which flower it is. */
interface Bloom {
  drawn: Placed;
  kind: string;
}

/** A colour as the graphics card keeps it, for telling one from another. */
const kindOf = (colour: Rgb): string =>
  colour.map((part) => Math.fround(part)).join(",");

const KINDS = [POPPY, DAISY, BROOM, LAVENDER].map((colour) => kindOf(colour));

const bloomsIn = (flowers: InstancedMesh): Bloom[] => {
  const colours = coloursIn(flowers);

  return placedIn(flowers).flatMap((drawn, index) => {
    const colour = colours[index];

    return colour ? [{ drawn, kind: kindOf(colour) }] : [];
  });
};

const blooms = bloomsIn(grass.flowers);

/** Whether a flower opens just under the tips of a tuft, near its middle. */
const opensIn = (flower: Placed, tuft: Placed): boolean =>
  Math.hypot(tuft.at.x - flower.at.x, tuft.at.z - flower.at.z) < 0.15 &&
  Math.abs(flower.at.y - (tuft.at.y + SUNK + tuft.size.y * OPENS_AT)) <
    ROUNDING;

/** The flower nearest to one of them. */
const nearestTo = (one: Bloom, among: readonly Bloom[]): Bloom => {
  let nearest = one;
  let reach = Infinity;

  for (const other of among) {
    const apart = Math.hypot(
      other.drawn.at.x - one.drawn.at.x,
      other.drawn.at.z - one.drawn.at.z
    );

    if (other !== one && apart < reach) {
      nearest = other;
      reach = apart;
    }
  }

  return nearest;
};

describe("the grass that is grown", () => {
  it("is every tuft there is, on a machine that can draw them all", () => {
    expect(grass.tufts.count).toBe(tufts.length);
    expect(grown).toHaveLength(tufts.length);
    expect(grass.tufts.material).toBe(material);
    expect(grass.flowers.material).toBe(material);
  });

  it("is a share of the tufts on a machine that cannot, down to none", () => {
    const some = growGrass(ground, material, 0.25);
    const none = growGrass(ground, material, 0);

    expect(some.tufts.count).toBe(Math.floor(tufts.length * 0.25));
    expect(some.flowers.count).toBeGreaterThan(0);
    expect(some.flowers.count).toBeLessThan(grass.flowers.count);
    expect(none.tufts.count).toBe(0);
    expect(none.flowers.count).toBe(0);
  });

  it("stands each tuft where it grows, its foot just under the ground", () => {
    const floating = grown.filter((one) => adrift(one) > ROUNDING);

    expect(floating).toHaveLength(0);
  });

  it("is a hand or two tall, and taller where it grows thick", () => {
    const wrong = grown.filter(
      ({ drawn }) => drawn.size.y < SHORTEST || drawn.size.y > TALLEST
    );

    const thick = grown.filter(({ tuft }) => tuft.lush > 0.8);
    const thin = grown.filter(({ tuft }) => tuft.lush < 0.3);

    expect(wrong).toHaveLength(0);
    expect(mean(thick.map(({ drawn }) => drawn.size.y))).toBeGreaterThan(
      mean(thin.map(({ drawn }) => drawn.size.y)) + 0.1
    );
  });

  it("is about as wide as it is tall, and as wide one way as the other", () => {
    const lopsided = grown.filter(
      ({ drawn: { size } }) =>
        size.x / size.y < 0.75 - ROUNDING ||
        size.x / size.y > 1.25 + ROUNDING ||
        Math.abs(size.x - size.z) > ROUNDING
    );

    expect(lopsided).toHaveLength(0);
  });

  it("is turned every which way", () => {
    const quarters = [0, 1, 2, 3].map(
      (quarter) =>
        grown.filter(
          ({ drawn }) => Math.floor(drawn.turn / (TAU / 4)) === quarter
        ).length / grown.length
    );

    expect(Math.min(...quarters)).toBeGreaterThan(0.2);
    expect(Math.max(...quarters)).toBeLessThan(0.3);
  });

  it("is greener by the water, and sun-dried away from it", () => {
    const watered = grown.filter(({ tuft }) => tuft.wet > 0.8);
    const parched = grown.filter(({ tuft }) => tuft.wet === 0);

    expect(mean(watered.map((one) => greenOf(one)))).toBeGreaterThan(
      mean(parched.map((one) => greenOf(one))) + 0.1
    );
  });

  it("takes the shadow of what stands over it, and is always drawn", () => {
    expect(grass.tufts.receiveShadow).toBeTruthy();
    expect(grass.flowers.receiveShadow).toBeTruthy();
    expect(grass.tufts.frustumCulled).toBeFalsy();
    expect(grass.flowers.frustumCulled).toBeFalsy();
  });
});

describe("a tuft of grass", () => {
  const corners = cornersOf(grass.tufts, "position");
  const tips = everyThird(corners, 2);
  const feet = [...everyThird(corners, 0), ...everyThird(corners, 1)];

  it("is seven pointed blades, rooted in the ground and a metre tall at most", () => {
    const heights = tips.map(([, height = 0]) => height);

    expect(corners).toHaveLength(21);
    expect(feet.every(([, height]) => height === 0)).toBeTruthy();
    expect(Math.min(...heights)).toBeGreaterThan(0.6);
    expect(Math.max(...heights)).toBeLessThanOrEqual(1);
  });

  it("leans every blade out from the middle, its tip beyond its foot", () => {
    const leaning = tips.filter(
      (tip, blade) =>
        outFromMiddle(tip) >
        Math.max(
          outFromMiddle(corners[blade * 3] ?? tip),
          outFromMiddle(corners[blade * 3 + 1] ?? tip)
        )
    );

    expect(leaning).toHaveLength(7);
    expect(Math.max(...tips.map((tip) => outFromMiddle(tip)))).toBeLessThan(
      1.1
    );
  });

  it("sways at its tips and not at its foot, further the taller the blade", () => {
    const sways = cornersOf(grass.tufts, "sway").flat();

    const offTheHeight = tips.map(([, height = 0], blade) =>
      Math.abs((sways[blade * 3 + 2] ?? 0) - height * 0.1)
    );

    expect(sways).toHaveLength(21);
    expect(sways.filter((_, index) => index % 3 !== 2)).toStrictEqual(
      Array.from({ length: 14 }, () => 0)
    );
    expect(Math.max(...offTheHeight)).toBeLessThan(ROUNDING);
  });

  it("is darker at the foot than at the tip", () => {
    const shades = cornersOf(grass.tufts, "color");
    const dark = Math.fround(0.64);

    expect(everyThird(shades, 0)).toStrictEqual(
      Array.from({ length: 7 }, () => [dark, dark, dark])
    );
    expect(everyThird(shades, 1)).toStrictEqual(everyThird(shades, 0));
    expect(everyThird(shades, 2)).toStrictEqual(
      Array.from({ length: 7 }, () => [1, 1, 1])
    );
  });

  it("is lit as the ground under it is, whichever way a blade faces", () => {
    expect(cornersOf(grass.tufts, "normal")).toStrictEqual(
      Array.from({ length: 21 }, () => [0, 1, 0])
    );
    expect(cornersOf(grass.flowers, "normal")).toStrictEqual(
      Array.from({ length: 15 }, () => [0, 1, 0])
    );
  });
});

describe("the flowers in the grass", () => {
  it("are in a few of the tufts, and never in more than one in five", () => {
    expect(grass.flowers.count).toBeGreaterThan(tufts.length / 100);
    expect(grass.flowers.count).toBeLessThan(tufts.length / 5);
    expect(blooms).toHaveLength(grass.flowers.count);
  });

  it("open just under the tips of a tuft, a hand from its middle at most", () => {
    const some = growGrass(ground, material, 0.1);
    const among = placedIn(some.tufts);
    const heads = placedIn(some.flowers);

    const rootless = heads.filter(
      (flower) => !among.some((tuft) => opensIn(flower, tuft))
    );

    expect(heads.length).toBeGreaterThan(100);
    expect(rootless).toHaveLength(0);
  });

  it("are a hand across at most, and as tall as they are wide", () => {
    const wrong = blooms.filter(
      ({ drawn: { size } }) =>
        size.x < 0.09 ||
        size.x > 0.16 ||
        Math.abs(size.x - size.y) > ROUNDING ||
        Math.abs(size.x - size.z) > ROUNDING
    );

    expect(wrong).toHaveLength(0);
  });

  it("are poppies, daisies, broom and lavender, and nothing else", () => {
    const found = new Set(blooms.map((bloom) => bloom.kind));

    expect(found.size).toBe(4);
    expect(KINDS.every((kind) => found.has(kind))).toBeTruthy();
  });

  it("keep to drifts of their own kind", () => {
    const amongTheirOwn = blooms.filter(
      (bloom) => nearestTo(bloom, blooms).kind === bloom.kind
    );

    expect(amongTheirOwn.length / blooms.length).toBeGreaterThan(0.5);
  });
});

describe("a flower head", () => {
  const corners = cornersOf(grass.flowers, "position");

  it("is five petals about a middle, a metre across", () => {
    const rim = [...everyThird(corners, 1), ...everyThird(corners, 2)];
    const reaches = rim.map((corner) => outFromMiddle(corner));

    expect(corners).toHaveLength(15);
    expect(
      everyThird(corners, 0).map((middle) => outFromMiddle(middle))
    ).toStrictEqual([0, 0, 0, 0, 0]);
    expect(Math.min(...reaches)).toBeCloseTo(0.5, 6);
    expect(Math.max(...reaches)).toBeCloseTo(0.5, 6);
  });

  it("is a shallow cup, its middle below its rim", () => {
    const middles = everyThird(corners, 0).map(([, height = 0]) => height);
    const rims = everyThird(corners, 1).map(([, height = 0]) => height);

    expect(Math.max(...middles)).toBeLessThan(0);
    expect(Math.min(...rims)).toBeGreaterThan(0);
    expect(Math.min(...rims) - Math.max(...middles)).toBeCloseTo(0.24, 6);
  });

  it("is dark in the middle, with every other petal a little darker", () => {
    const shades = cornersOf(grass.flowers, "color");
    const dark = Math.fround(0.74);
    const paler = Math.fround(0.9);

    expect(shades).toHaveLength(15);
    expect(everyThird(shades, 0)).toStrictEqual(
      Array.from({ length: 5 }, () => [dark, dark, dark])
    );
    expect(everyThird(shades, 1).map(([shade]) => shade)).toStrictEqual([
      1,
      paler,
      1,
      paler,
      1,
    ]);
    expect(everyThird(shades, 2)).toStrictEqual(everyThird(shades, 1));
  });

  it("nods all of a piece in a breeze", () => {
    expect(cornersOf(grass.flowers, "sway").flat()).toStrictEqual(
      Array.from({ length: 15 }, () => Math.fround(0.07))
    );
  });
});

describe("what the grass is drawn with", () => {
  it("is seen from both sides, each tuft in a colour of its own", () => {
    expect(material.side).toBe(DoubleSide);
    expect(material.vertexColors).toBeTruthy();
    expect(material.customProgramCacheKey()).toBe("grass");
  });

  it("is lit the same from either side of a blade", () => {
    const plain = ShaderLib.lambert.fragmentShader;
    const { fragmentShader, vertexShader } = compiled(material);

    expect(plain).toContain("#include <normal_fragment_begin>");
    expect(fragmentShader).not.toContain("#include <normal_fragment_begin>");
    expect(fragmentShader).toContain("vec3 normal = normalize(vNormal);");
    expect(vertexShader).toBe(ShaderLib.lambert.vertexShader);
  });
});
