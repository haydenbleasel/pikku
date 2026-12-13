import { BufferAttribute } from "three";
import type { BufferGeometry } from "three";

import { toGeometry } from "./kit.ts";
import type { Form } from "./kit.ts";
import { clamp } from "./maths.ts";

/**
 * Whatever grows and so moves in the wind: trees, shrubs, leaves. It is a
 * form like any other, with one more thing known about each corner: how
 * far it is free to move.
 */
export interface Growing extends Form {
  /** How far each corner travels in a full breeze, in metres. */
  sways: number[];
}

export const createGrowing = (): Growing => ({
  colours: [],
  positions: [],
  sways: [],
});

export interface Rooting {
  /** How high its foot is, and how tall it stands above that, in metres. */
  foot: number;
  height: number;
  /** How far its top travels in a full breeze, in metres. */
  reach: number;
  /** The share of its height, from the foot, that does not move at all. */
  stiff?: number;
}

/** How much more the top of a plant moves than its middle. */
const WHIP = 1.5;

/**
 * Plants a form: it is held fast at its foot and moves more the higher up
 * it goes.
 */
export const rooted = (
  into: Growing,
  part: Form,
  { foot, height, reach, stiff = 0 }: Rooting
): void => {
  for (let index = 1; index < part.positions.length; index += 3) {
    const up =
      ((part.positions[index] ?? foot) - foot) / Math.max(height, 0.01);

    const free = clamp((up - stiff) / Math.max(1 - stiff, 0.01), 0, 1);
    into.sways.push(reach * free ** WHIP);
  }

  into.positions.push(...part.positions);
  into.colours.push(...part.colours);
};

/**
 * Hangs a form out in the wind as cloth is hung: `looseAt` says how far
 * each corner is free to flap, in metres, and 0 holds it fast.
 */
export const hung = (
  into: Growing,
  part: Form,
  looseAt: (x: number, y: number, z: number) => number
): void => {
  for (let index = 0; index < part.positions.length; index += 3) {
    // Cloth is told from what is rooted by the sign of its sway.
    into.sways.push(
      -looseAt(
        part.positions[index] ?? 0,
        part.positions[index + 1] ?? 0,
        part.positions[index + 2] ?? 0
      )
    );
  }

  into.positions.push(...part.positions);
  into.colours.push(...part.colours);
};

/** Turns what grows into something that can be drawn. */
export const growingGeometry = (growing: Growing): BufferGeometry => {
  const geometry = toGeometry(growing);
  geometry.setAttribute(
    "sway",
    new BufferAttribute(new Float32Array(growing.sways), 1)
  );

  return geometry;
};
