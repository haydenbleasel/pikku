import { BufferAttribute, BufferGeometry, Mesh } from "three";
import type { Material } from "three";

import { toGround } from "./island.ts";
import { createForm, facingOut, loft, triangle } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import { clamp, mix } from "./maths.ts";
import type { Rgb } from "./palette.ts";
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
} from "./palette.ts";
import { SCHOOLS, swimmerAt } from "./schools.ts";
import type { FishKind, Swimmer } from "./schools.ts";

/**
 * The fish as they are drawn. Each is one small body with broad facets, a
 * fin on its back and a forked tail, built with its nose along x. All of
 * them are one mesh, and every corner of it is moved each frame: that is
 * how a fish bends as it swims, which no fish made of stiff parts would.
 *
 * The sea is a sheet that is thicker to look through the deeper its bed is,
 * and so it would hide a fish that swims just under the top of deep water.
 * The fish are drawn after the sea instead, and a little thin, which is how
 * a fish a hand's width down is seen wherever it is.
 */

/**
 * How solid a fish is drawn, from 0 to 1: the rest is the sea over it. By
 * night the sea is dark and less is seen through it.
 */
export const FISH_SEEN = 0.78;
const FISH_SEEN_BY_NIGHT = 0.45;

/** After the sea, which is drawn at 1, and before the rain, which is at 2. */
const AFTER_THE_SEA = 1.5;

/** What one kind of fish looks like. Lengths are in metres. */
interface Look {
  back: Rgb;
  belly: Rgb;
  /** How long it is, nose to tail. It is drawn big, to be seen from afar. */
  long: number;
  /** How deep and how wide its body is, as shares of its length. */
  deep: number;
  wide: number;
}

const LOOKS: Readonly<Record<FishKind, Look>> = {
  amber: {
    back: FISH_AMBER,
    belly: FISH_AMBER_PALE,
    deep: 0.21,
    long: 0.5,
    wide: 0.08,
  },
  blue: {
    back: FISH_BLUE,
    belly: FISH_BLUE_PALE,
    deep: 0.15,
    long: 0.76,
    wide: 0.08,
  },
  gold: {
    back: FISH_GOLD,
    belly: FISH_GOLD_PALE,
    deep: 0.24,
    long: 0.38,
    wide: 0.07,
  },
  silver: {
    back: FISH_SLATE,
    belly: FISH_SILVER,
    deep: 0.12,
    long: 0.34,
    wide: 0.06,
  },
};

/**
 * A fish's body from its tail to its nose: how far along it each ring is,
 * and how much of its depth and its width it has there.
 */
const RINGS: readonly (readonly [along: number, deep: number, wide: number])[] =
  [
    [-0.3, 0.2, 0.2],
    [-0.12, 0.72, 0.75],
    [0.12, 1, 1],
    [0.34, 0.7, 0.8],
    [0.5, 0.08, 0.1],
  ];

/** A flat piece that is seen from both of its sides. */
const fin = (into: Form, a: Vec, b: Vec, c: Vec, colour: Rgb): void => {
  triangle(into, a, b, c, colour);
  triangle(into, a, c, b, colour);
};

/** One fish of a kind, its nose towards +x and its middle at the origin. */
const fishForm = ({ back, belly, deep, long, wide }: Look): Form => {
  const body = createForm();
  const high = (deep * long) / 2;
  const broad = (wide * long) / 2;

  loft(
    body,
    RINGS.map(([along, tall, across]): Vec[] => [
      [along * long, high * tall, 0],
      [along * long, 0, broad * across],
      [along * long, -high * tall, 0],
      [along * long, 0, -broad * across],
    ]),
    {
      end: back,
      // The two facets that meet along the top are its back.
      side: (_ring, side) => (side === 0 || side === 3 ? back : belly),
      start: shade(back, 0.9),
    }
  );
  const form = facingOut(body);
  const dark = shade(back, 0.8);

  fin(
    form,
    [0.16 * long, high * 0.9, 0],
    [-0.14 * long, high * 0.66, 0],
    [-0.04 * long, high * 1.7, 0],
    dark
  );

  // The tail is forked: two blades from the root, one up and one down.
  for (const up of [-1, 1]) {
    fin(
      form,
      [-0.27 * long, 0, 0],
      [-0.5 * long, up * high * 1.25, 0],
      [-0.4 * long, 0, 0],
      dark
    );
  }

  return form;
};

/** How far the tail swings to each side, as a share of the fish's length. */
const SWING = 0.17;

/** How far down the body the wave has got by the tail, as an angle. */
const WAVE = 2.3;

/** A fish in the mesh: which corners are its own, and what it is built from. */
interface Drawn {
  school: number;
  index: number;
  /** Its form as it lies still, and how long it is. */
  still: Float32Array;
  long: number;
  /** Where its first number is among the mesh's. */
  from: number;
}

/** Writes one fish into the mesh, bent, turned and set down where it is. */
const place = (
  { from, long, still }: Drawn,
  { at, heading, lift, pitch, size, stroke }: Swimmer,
  positions: Float32Array
): void => {
  const spot = toGround(at);
  const up = Math.sin(pitch);
  const level = Math.cos(pitch);
  const south = Math.sin(heading);
  const east = Math.cos(heading);

  for (let corner = 0; corner < still.length; corner += 3) {
    const along = still[corner] ?? 0;
    const high = still[corner + 1] ?? 0;
    // The wave grows from nothing at the nose to its whole swing at the tail.
    const back = clamp(0.5 - along / long, 0, 1);

    const aside =
      (still[corner + 2] ?? 0) +
      long * SWING * back * back * Math.sin(stroke - back * WAVE);

    const forward = (along * level - high * up) * size;
    const index = from + corner;
    positions[index] = spot.x + forward * east - aside * size * south;
    positions[index + 1] = lift + (along * up + high * level) * size;
    positions[index + 2] = spot.z + forward * south + aside * size * east;
  }
};

/** Gives every facet the way it faces, since each has been moved. */
const face = (positions: Float32Array, normals: Float32Array): void => {
  for (let facet = 0; facet + 8 < positions.length; facet += 9) {
    const ax = positions[facet] ?? 0;
    const ay = positions[facet + 1] ?? 0;
    const az = positions[facet + 2] ?? 0;
    const ux = (positions[facet + 3] ?? 0) - ax;
    const uy = (positions[facet + 4] ?? 0) - ay;
    const uz = (positions[facet + 5] ?? 0) - az;
    const vx = (positions[facet + 6] ?? 0) - ax;
    const vy = (positions[facet + 7] ?? 0) - ay;
    const vz = (positions[facet + 8] ?? 0) - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;

    for (let corner = 0; corner < 9; corner += 3) {
      normals[facet + corner] = nx / length;
      normals[facet + corner + 1] = ny / length;
      normals[facet + corner + 2] = nz / length;
    }
  }
};

export interface Fish {
  mesh: Mesh;
  /**
   * Moves every fish on. `dark` is how dark it is, from 0 to 1, and `tide`
   * how high the sea stands, from -1 to 1.
   */
  update: (seconds: number, dark: number, tide?: number) => void;
}

/** Builds the fish. Their material has to be one that can be seen through. */
export const createFish = (material: Material): Fish => {
  const colours: number[] = [];
  const drawn: Drawn[] = [];
  let total = 0;

  for (const [school, { count, kind }] of SCHOOLS.entries()) {
    const look = LOOKS[kind];
    const form = fishForm(look);
    const still = new Float32Array(form.positions);

    for (let index = 0; index < count; index += 1) {
      drawn.push({ from: total, index, long: look.long, school, still });
      colours.push(...form.colours);
      total += still.length;
    }
  }

  const positions = new Float32Array(total);
  const normals = new Float32Array(total);
  const geometry = new BufferGeometry();
  const placed = new BufferAttribute(positions, 3);
  const facing = new BufferAttribute(normals, 3);
  geometry.setAttribute("position", placed);
  geometry.setAttribute("normal", facing);
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(colours), 3)
  );

  const mesh = new Mesh(geometry, material);
  // They are all over the sea, so there is never a time to leave them out.
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.renderOrder = AFTER_THE_SEA;

  const update = (seconds: number, dark: number, tide = 0): void => {
    material.opacity = mix(FISH_SEEN, FISH_SEEN_BY_NIGHT, dark);

    for (const fish of drawn) {
      const school = SCHOOLS[fish.school];

      if (school) {
        place(fish, swimmerAt(school, fish.index, seconds, tide), positions);
      }
    }

    face(positions, normals);
    placed.needsUpdate = true;
    facing.needsUpdate = true;
  };

  update(0, 0);

  return { mesh, update };
};
