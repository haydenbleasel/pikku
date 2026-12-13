import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from "three";
import type { Material } from "three";

import type { Point } from "../../world/map.ts";
import { createRandom, hashUnit } from "../../world/random.ts";
import type { Ground } from "./ground.ts";
import { SHORE, toGround } from "./island.ts";
import { TAU, mix } from "./maths.ts";
import { lushAt, wetAt } from "./meadow.ts";
import { noise } from "./noise.ts";
import type { Rgb } from "./palette.ts";
import {
  BROOM,
  DAISY,
  GRASS,
  GRASS_DRY,
  GRASS_FRESH,
  LAVENDER,
  POPPY,
  blend,
  vary,
} from "./palette.ts";

/**
 * The grass, and the flowers in it. A tuft is a handful of pointed blades;
 * there are tens of thousands of them, all the one shape, each set down with
 * its own turn, size and colour. They are drawn in one go.
 */

/** A tuft of grass, on the map. */
export interface Tuft extends Point {
  /** How thick the grass is here, and how well watered: 0 to 1. */
  lush: number;
  wet: number;
  /** A roll of the dice for this tuft alone. */
  roll: number;
}

/** How far apart tufts are where the grass is thickest, in map units. */
const STEP = 2.3;
const SHUFFLE_SEED = 77;

/**
 * Where every tuft of grass on the island grows. They come in no order, so
 * that any share of them, taken from the front, is spread over the island.
 */
export const tuftsOn = (): Tuft[] => {
  const west = Math.min(...SHORE.map((point) => point.x));
  const east = Math.max(...SHORE.map((point) => point.x));
  const north = Math.min(...SHORE.map((point) => point.y));
  const south = Math.max(...SHORE.map((point) => point.y));
  const tufts: Tuft[] = [];

  for (let row = 0; north + row * STEP < south; row += 1) {
    for (let column = 0; west + column * STEP < east; column += 1) {
      const point = {
        x: west + (column + hashUnit(column, row)) * STEP,
        y: north + (row + hashUnit(row + 5003, column)) * STEP,
      };

      const lush = lushAt(point);
      const roll = hashUnit(column + 9001, row);

      if (lush > 0.03 && roll < lush ** 0.6) {
        tufts.push({ ...point, lush, roll, wet: wetAt(point) });
      }
    }
  }

  const random = createRandom(SHUFFLE_SEED);

  for (let index = tufts.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    const held = tufts[index];
    const swapped = tufts[other];

    if (held && swapped) {
      tufts[index] = swapped;
      tufts[other] = held;
    }
  }

  return tufts;
};

/** How many blades a tuft has, and how far its tips travel in a breeze. */
const BLADES = 7;
const TIP_SWAY = 0.1;

/** How dark a blade is at its foot, as a share of its colour at the tip. */
const FOOT_SHADE = 0.64;

interface Cut {
  positions: number[];
  shades: number[];
  sways: number[];
}

const toDrawn = ({ positions, shades, sways }: Cut): BufferGeometry => {
  const corners = positions.length / 3;
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(positions), 3)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(
      new Float32Array(shades.flatMap((shade) => [shade, shade, shade])),
      3
    )
  );
  // Grass is lit as the ground under it is, whichever way a blade faces.
  geometry.setAttribute(
    "normal",
    new BufferAttribute(
      new Float32Array(Array.from({ length: corners }, () => [0, 1, 0]).flat()),
      3
    )
  );
  geometry.setAttribute(
    "sway",
    new BufferAttribute(new Float32Array(sways), 1)
  );

  return geometry;
};

/** One tuft, a metre tall, to be sized as it is set down. */
const tuftForm = (): BufferGeometry => {
  const cut: Cut = { positions: [], shades: [], sways: [] };

  for (let blade = 0; blade < BLADES; blade += 1) {
    const round = ((blade + hashUnit(blade, 3) * 0.7) / BLADES) * TAU;
    const out = 0.1 + hashUnit(blade, 5) * 0.22;
    const lean = 0.22 + hashUnit(blade, 7) * 0.5;
    const height = 0.62 + hashUnit(blade, 9) * 0.38;
    const width = 0.11 + hashUnit(blade, 11) * 0.07;
    const footX = Math.cos(round) * out;
    const footZ = Math.sin(round) * out;
    const acrossX = -Math.sin(round) * width;
    const acrossZ = Math.cos(round) * width;
    cut.positions.push(
      footX - acrossX,
      0,
      footZ - acrossZ,
      footX + acrossX,
      0,
      footZ + acrossZ,
      footX + Math.cos(round) * lean,
      height,
      footZ + Math.sin(round) * lean
    );
    cut.shades.push(FOOT_SHADE, FOOT_SHADE, 1);
    cut.sways.push(0, 0, TIP_SWAY * height);
  }

  return toDrawn(cut);
};

/** How many petals a flower has, and how far it nods in a breeze. */
const PETALS = 5;
const NOD = 0.07;

/** One flower head, a metre across, seen from above and from the side. */
const flowerForm = (): BufferGeometry => {
  const cut: Cut = { positions: [], shades: [], sways: [] };

  for (let petal = 0; petal < PETALS; petal += 1) {
    const from = (petal / PETALS) * TAU;
    const to = ((petal + 1) / PETALS) * TAU;
    cut.positions.push(
      0,
      -0.12,
      0,
      Math.cos(to) * 0.5,
      0.12,
      Math.sin(to) * 0.5,
      Math.cos(from) * 0.5,
      0.12,
      Math.sin(from) * 0.5
    );
    const shade = petal % 2 === 0 ? 1 : 0.9;
    cut.shades.push(0.74, shade, shade);
    cut.sways.push(NOD, NOD, NOD);
  }

  return toDrawn(cut);
};

/** The colour of a tuft: greener by water, sun-dried away from it. */
const tuftColour = ({ lush, roll, wet, x, y }: Tuft): Rgb => {
  const dry = noise(x / 31, y / 31, 12) * 0.75 + (1 - lush) * 0.25;
  const base = blend(GRASS, GRASS_DRY, Math.max(0, dry - wet * 0.6));

  return vary(blend(base, GRASS_FRESH, wet * 0.75), roll, 0.14);
};

const FLOWERS: readonly Rgb[] = [POPPY, DAISY, BROOM, LAVENDER, DAISY];

/** Which flower grows at a point: they keep to drifts of their own kind. */
const flowerAt = ({ x, y }: Point, roll: number): Rgb => {
  const drift = noise(x / 44, y / 44, 21) * 0.8 + roll * 0.2;

  return FLOWERS[Math.floor(drift * FLOWERS.length)] ?? DAISY;
};

/** One tuft in so many has a flower in it, where flowers grow at all. */
const FLOWER_EVERY = 5;

/** How tall a tuft stands, shortest and tallest, in metres. */
const SHORTEST = 0.2;
const TALLEST = 0.44;

/**
 * What grass is drawn with. A blade is seen from both of its sides and is
 * lit the same from either, as the ground under it is.
 */
export const grassMaterial = (): MeshLambertMaterial => {
  const material = new MeshLambertMaterial({
    side: DoubleSide,
    vertexColors: true,
  });

  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;"
    );
  };

  material.customProgramCacheKey = () => "grass";

  return material;
};

const heightOf = (tuft: Tuft): number =>
  mix(SHORTEST, TALLEST, tuft.lush * 0.6 + tuft.roll * 0.4);

export interface Grass {
  /** The tufts, and the flower heads among them. */
  tufts: InstancedMesh;
  flowers: InstancedMesh;
}

/**
 * Grows the grass. `share` is how much of it to grow, from 0 to 1, for a
 * machine that cannot draw it all.
 */
export const growGrass = (
  ground: Ground,
  material: Material,
  share: number
): Grass => {
  const all = tuftsOn();
  const grown = all.slice(0, Math.floor(all.length * share));

  const blooming = grown.filter(
    (tuft, index) =>
      index % FLOWER_EVERY === 0 &&
      tuft.lush > 0.55 &&
      noise(tuft.x / 27, tuft.y / 27, 30) > 0.52
  );

  const tufts = new InstancedMesh(tuftForm(), material, grown.length);
  const flowers = new InstancedMesh(flowerForm(), material, blooming.length);
  const matrix = new Matrix4();
  const turn = new Quaternion();
  const upright = new Vector3(0, 1, 0);
  const at = new Vector3();
  const size = new Vector3();
  const colour = new Color();

  for (const [index, tuft] of grown.entries()) {
    const spot = toGround(tuft);
    const tall = heightOf(tuft);
    const wide = tall * (0.75 + hashUnit(index, 51) * 0.5);
    at.set(spot.x, ground.heightAt(spot.x, spot.z) - 0.02, spot.z);
    turn.setFromAxisAngle(upright, hashUnit(index, 53) * TAU);
    size.set(wide, tall, wide);
    tufts.setMatrixAt(index, matrix.compose(at, turn, size));
    tufts.setColorAt(index, colour.setRGB(...tuftColour(tuft)));
  }

  for (const [index, tuft] of blooming.entries()) {
    const spot = toGround(tuft);
    const wide = 0.09 + hashUnit(index, 61) * 0.07;
    at.set(
      spot.x + (hashUnit(index, 63) - 0.5) * 0.2,
      ground.heightAt(spot.x, spot.z) + heightOf(tuft) * 0.92,
      spot.z + (hashUnit(index, 65) - 0.5) * 0.2
    );
    turn.setFromAxisAngle(upright, hashUnit(index, 67) * TAU);
    size.set(wide, wide, wide);
    flowers.setMatrixAt(index, matrix.compose(at, turn, size));
    flowers.setColorAt(
      index,
      colour.setRGB(...flowerAt(tuft, hashUnit(index, 69)))
    );
  }

  for (const mesh of [tufts, flowers]) {
    mesh.instanceMatrix.needsUpdate = true;

    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }

    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
  }

  return { flowers, tufts };
};
