import {
  BufferAttribute,
  BufferGeometry,
  IcosahedronGeometry,
  Matrix4,
  Vector3,
} from "three";

import { hashUnit } from "../../world/random.ts";
import { TAU } from "./maths.ts";
import type { Rgb } from "./palette.ts";

/**
 * The building kit. Everything on the island is made from a few simple
 * solids with broad, flat facets, each facet one colour. A form is only a
 * list of triangles until it is turned into something to draw.
 */

export type Vec = readonly [number, number, number];

export interface Form {
  positions: number[];
  colours: number[];
}

export const createForm = (): Form => ({ colours: [], positions: [] });

/** Adds one triangle, its corners going anticlockwise seen from outside. */
export const triangle = (
  into: Form,
  a: Vec,
  b: Vec,
  c: Vec,
  colour: Rgb
): void => {
  into.positions.push(...a, ...b, ...c);
  into.colours.push(...colour, ...colour, ...colour);
};

const distanceSquared = (a: Vec, b: Vec): number =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Adds a four-cornered facet as two triangles, cut the shorter way. */
export const quad = (
  into: Form,
  [a, b, c, d]: readonly [Vec, Vec, Vec, Vec],
  colour: Rgb
): void => {
  if (distanceSquared(a, c) <= distanceSquared(b, d)) {
    triangle(into, a, b, c, colour);
    triangle(into, a, c, d, colour);
  } else {
    triangle(into, a, b, d, colour);
    triangle(into, b, c, d, colour);
  }
};

const middleOf = (points: readonly Vec[]): Vec => {
  let x = 0;
  let y = 0;
  let z = 0;

  for (const point of points) {
    x += point[0];
    y += point[1];
    z += point[2];
  }

  const count = Math.max(1, points.length);

  return [x / count, y / count, z / count];
};

export interface LoftLook {
  /** The colour of a facet on the side, by which ring and which side. */
  side: (ring: number, side: number) => Rgb;
  /** The colour that closes off the first ring. Left open without one. */
  start?: Rgb;
  /** The colour that closes off the last ring. Left open without one. */
  end?: Rgb;
}

const closeOff = (into: Form, ring: readonly Vec[], colour: Rgb): void => {
  const middle = middleOf(ring);

  for (const [index, point] of ring.entries()) {
    const next = ring[(index + 1) % ring.length];

    if (next) {
      triangle(into, middle, point, next, colour);
    }
  }
};

/**
 * Stretches a skin over a row of rings, each with the same number of points:
 * a body, a trunk, a pot. Which way its facets face is not settled here;
 * see `facingOut`.
 */
export const loft = (
  into: Form,
  rings: readonly (readonly Vec[])[],
  look: LoftLook
): void => {
  for (const [index, ring] of rings.entries()) {
    const next = rings[index + 1];

    if (next) {
      for (const [side, a] of ring.entries()) {
        const b = ring[(side + 1) % ring.length];
        const c = next[(side + 1) % next.length];
        const d = next[side];

        if (b && c && d) {
          quad(into, [a, b, c, d], look.side(index, side));
        }
      }
    }
  }

  const [first] = rings;
  const last = rings.at(-1);

  if (first && look.start) {
    closeOff(into, first, look.start);
  }

  if (last && look.end) {
    closeOff(into, last, look.end);
  }
};

const cornerOf = (form: Form, index: number): Vec => [
  form.positions[index] ?? 0,
  form.positions[index + 1] ?? 0,
  form.positions[index + 2] ?? 0,
];

const CORNER = 3;
const FACET = CORNER * 3;

/**
 * Turns every facet of a solid to face away from its middle. Forms are
 * built without minding which way round their corners go, then put right
 * here. It suits anything that can be seen whole from its own middle.
 */
export const facingOut = (form: Form): Form => {
  const corners: Vec[] = [];

  for (let index = 0; index < form.positions.length; index += CORNER) {
    corners.push(cornerOf(form, index));
  }

  const middle = middleOf(corners);
  const positions = [...form.positions];

  for (let index = 0; index < positions.length; index += FACET) {
    const a = cornerOf(form, index);
    const b = cornerOf(form, index + CORNER);
    const c = cornerOf(form, index + CORNER * 2);

    const normal = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(
      new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    );

    const outwards = new Vector3(
      (a[0] + b[0] + c[0]) / CORNER - middle[0],
      (a[1] + b[1] + c[1]) / CORNER - middle[1],
      (a[2] + b[2] + c[2]) / CORNER - middle[2]
    );

    if (normal.dot(outwards) < 0) {
      positions.splice(index + CORNER, CORNER * 2, ...c, ...b);
    }
  }

  return { colours: form.colours, positions };
};

/**
 * Turns every facet of a form to face its middle: the inside of a bowl, or
 * of a boat.
 */
export const facingIn = (form: Form): Form => {
  const { colours, positions } = facingOut(form);

  for (let index = 0; index < positions.length; index += FACET) {
    const b = positions.slice(index + CORNER, index + CORNER * 2);
    const c = positions.slice(index + CORNER * 2, index + FACET);
    positions.splice(index + CORNER, CORNER * 2, ...c, ...b);
  }

  return { colours, positions };
};

/**
 * Turns every facet of a form to face the sky: the top of a cushion, or of
 * anything else that lies open under it and dips in the middle.
 */
export const facingUp = (form: Form): Form => {
  const positions = [...form.positions];

  for (let index = 0; index < positions.length; index += FACET) {
    const a = cornerOf(form, index);
    const b = cornerOf(form, index + CORNER);
    const c = cornerOf(form, index + CORNER * 2);
    const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);

    if (up < 0) {
      positions.splice(index + CORNER, CORNER * 2, ...c, ...b);
    }
  }

  return { colours: form.colours, positions };
};

/** Adds one form to another, moved by a matrix if one is given. */
export const add = (into: Form, part: Form, matrix?: Matrix4): void => {
  if (!matrix) {
    into.positions.push(...part.positions);
    into.colours.push(...part.colours);

    return;
  }

  const point = new Vector3();

  for (let index = 0; index < part.positions.length; index += CORNER) {
    point.fromArray(part.positions, index).applyMatrix4(matrix);
    into.positions.push(point.x, point.y, point.z);
  }

  into.colours.push(...part.colours);
};

/** A matrix that turns something about the upright, then moves it. */
export const placedAt = (
  x: number,
  y: number,
  z: number,
  turn = 0,
  scale = 1
): Matrix4 =>
  new Matrix4()
    .makeRotationY(turn)
    .scale(new Vector3(scale, scale, scale))
    .setPosition(x, y, z);

/** How square a ring is: 2 is an oval, and more is boxier. */
const ROUND = 2;

const squared = (value: number, squareness: number): number =>
  Math.sign(value) * Math.abs(value) ** (ROUND / squareness);

export interface RingOutline {
  sides: number;
  /** How far round the first point is, as a share of one side. */
  turn?: number;
  squareness?: number;
}

/**
 * A level ring of points about an upright axis, going round from the east.
 * `radiusX` and `radiusZ` are its reach east and south.
 */
export const levelRing = (
  [x, y, z]: Vec,
  radiusX: number,
  radiusZ: number,
  { sides, turn = 0, squareness = ROUND }: RingOutline
): Vec[] =>
  Array.from({ length: sides }, (_, index): Vec => {
    const angle = ((index + turn) / sides) * TAU;

    return [
      x + radiusX * squared(Math.cos(angle), squareness),
      y,
      z + radiusZ * squared(Math.sin(angle), squareness),
    ];
  });

/**
 * A ring of points standing across the x axis, for anything that lies along
 * it, such as a body. `radiusY` and `radiusZ` are its reach up and sideways.
 */
export const uprightRing = (
  [x, y, z]: Vec,
  radiusY: number,
  radiusZ: number,
  { sides, turn = 0, squareness = ROUND }: RingOutline
): Vec[] =>
  Array.from({ length: sides }, (_, index): Vec => {
    const angle = ((index + turn) / sides) * TAU;

    return [
      x,
      y + radiusY * squared(Math.sin(angle), squareness),
      z + radiusZ * squared(Math.cos(angle), squareness),
    ];
  });

/** A round outline on the ground about a spot, for a slab to stand on. */
export const roundOutline = (
  [x, z]: readonly [number, number],
  reach: number,
  sides: number
): (readonly [number, number])[] =>
  Array.from({ length: sides }, (_, index) => {
    const round = (index / sides) * TAU;

    return [x + Math.cos(round) * reach, z + Math.sin(round) * reach] as const;
  });

export interface SlabLook {
  top: Rgb;
  side: Rgb;
  /** How far the top edge is cut back, in metres. */
  bevel?: number;
}

/** The outline of something on the ground: the points it has its corners at. */
export type Outline = readonly (readonly [number, number])[];

/**
 * A flat-topped block standing on an outline, which is given as points on
 * the ground: a paver, a ledge, a tabletop. Its underside is left open.
 */
export const slab = (
  into: Form,
  outline: Outline,
  [bottom, top]: readonly [number, number],
  { top: topColour, side, bevel = 0 }: SlabLook
): void => {
  const at = (height: number, inset: number): Vec[] => {
    const middle = middleOf(outline.map(([x, z]): Vec => [x, 0, z]));

    return outline.map(([x, z]): Vec => {
      const reach = Math.hypot(x - middle[0], z - middle[2]) || 1;
      const keep = Math.max(0, 1 - inset / reach);

      return [
        middle[0] + (x - middle[0]) * keep,
        height,
        middle[2] + (z - middle[2]) * keep,
      ];
    });
  };

  const part = createForm();

  const rings =
    bevel > 0
      ? [at(bottom, 0), at(top - bevel, 0), at(top, bevel)]
      : [at(bottom, 0), at(top, 0)];

  loft(part, rings, { end: topColour, side: () => side });
  add(into, facingOut(part));
};

/**
 * A round, flat thing closed all over, so that it can be seen from below: a
 * table top, a plate, the seat of a stool. `at` is the middle of its foot.
 */
export const disc = (
  into: Form,
  [x, y, z]: Vec,
  [reach, thick]: readonly [number, number],
  { top, side }: SlabLook,
  sides = 8
): void => {
  const part = createForm();
  loft(
    part,
    [y, y + thick].map((height) =>
      levelRing([x, height, z], reach, reach, { sides })
    ),
    { end: top, side: () => side, start: side }
  );
  add(into, facingOut(part));
};

/**
 * The ground a box covers: its four corners about a spot, for a box so wide
 * and so deep, turned about the upright.
 */
export const boxOutline = (
  [x, z]: readonly [number, number],
  [width, depth]: readonly [number, number],
  turn = 0
): Outline => {
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);

  return (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([sx, sz]): [number, number] => {
    const dx = (sx * width) / 2;
    const dz = (sz * depth) / 2;

    return [x + dx * cos + dz * sin, z - dx * sin + dz * cos];
  });
};

/** A box standing on the ground at a spot, turned about the upright. */
export const box = (
  into: Form,
  [x, y, z]: Vec,
  [width, height, depth]: Vec,
  colour: Rgb | SlabLook,
  turn = 0
): void => {
  const look: SlabLook =
    "top" in colour ? colour : { side: colour, top: colour };

  slab(into, boxOutline([x, z], [width, depth], turn), [y, y + height], look);
};

/** Whether a thickness is one width all the way along, and not one for each end. */
const isEven = (
  thickness: number | readonly [number, number]
): thickness is number => typeof thickness === "number";

/**
 * A straight length of something square between two points: a post, a
 * rail, a branch. `thickness` is its width at each end.
 */
export const beam = (
  into: Form,
  from: Vec,
  to: Vec,
  thickness: number | readonly [number, number],
  colour: Rgb,
  sides = 4
): void => {
  const [thickFrom, thickTo] = isEven(thickness)
    ? [thickness, thickness]
    : thickness;

  const start = new Vector3(...from);
  const end = new Vector3(...to);
  const along = end.clone().sub(start).normalize();
  const aside = new Vector3(0, 1, 0).cross(along);

  if (aside.lengthSq() < 1e-6) {
    aside.set(1, 0, 0);
  }

  aside.normalize();
  const across = along.clone().cross(aside).normalize();

  const ringAt = (centre: Vector3, radius: number): Vec[] =>
    Array.from({ length: sides }, (_, index): Vec => {
      const angle = ((index + 0.5) / sides) * TAU;

      const point = centre
        .clone()
        .addScaledVector(aside, Math.cos(angle) * radius)
        .addScaledVector(across, Math.sin(angle) * radius);

      return [point.x, point.y, point.z];
    });

  // A square's corners are further out than its sides are.
  const reach = 1 / Math.cos(Math.PI / sides) / 2;
  const part = createForm();
  loft(part, [ringAt(start, thickFrom * reach), ringAt(end, thickTo * reach)], {
    end: colour,
    side: () => colour,
    start: colour,
  });
  add(into, facingOut(part));
};

export interface BlobLook {
  /** Its reach east, up and south, in metres. */
  radius: Vec;
  /** How finely it is cut: 0 has 20 facets and 1 has 80. */
  detail?: number;
  /** How far its corners are pushed in and out, as a share of its size. */
  roughness?: number;
  seed: number;
  colour: (roll: number) => Rgb;
}

/** Corners this close together are the same corner. */
const SNAP = 1000;

/** A rough lump with broad facets: a boulder, the crown of a tree. */
export const blob = (
  into: Form,
  [x, y, z]: Vec,
  { radius, detail = 0, roughness = 0.12, seed, colour }: BlobLook
): void => {
  const ball = new IcosahedronGeometry(1, detail).getAttribute("position");

  const cornerAt = (index: number): Vec => {
    const px = ball.getX(index);
    const py = ball.getY(index);
    const pz = ball.getZ(index);

    const key =
      Math.round(px * SNAP) * 31 +
      Math.round(py * SNAP) * 17 +
      Math.round(pz * SNAP);

    const push = 1 + (hashUnit(seed, key) - 0.5) * 2 * roughness;

    return [
      x + px * radius[0] * push,
      y + py * radius[1] * push,
      z + pz * radius[2] * push,
    ];
  };

  for (let index = 0; index < ball.count; index += CORNER) {
    triangle(
      into,
      cornerAt(index),
      cornerAt(index + 1),
      cornerAt(index + 2),
      colour(hashUnit(seed + 1, index))
    );
  }
};

/** Turns a form into something that can be drawn. */
export const toGeometry = (form: Form): BufferGeometry => {
  const geometry = new BufferGeometry();
  geometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(form.positions), CORNER)
  );
  geometry.setAttribute(
    "color",
    new BufferAttribute(new Float32Array(form.colours), CORNER)
  );
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();

  return geometry;
};
