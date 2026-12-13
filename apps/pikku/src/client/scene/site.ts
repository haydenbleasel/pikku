import { Matrix4, Vector3 } from "three";

import type { Point } from "../../world/map.ts";
import type { Year } from "../../world/year.ts";
import type { Ground } from "./ground.ts";
import { createGrowing } from "./growth.ts";
import type { Growing } from "./growth.ts";
import { toGround } from "./island.ts";
import { add, createForm } from "./kit.ts";
import type { Form, Vec } from "./kit.ts";
import type { Building } from "./layout.ts";

/**
 * What the island's scenery is built into: one form for everything matte
 * that stands still, one for all that grows and moves in the wind, one for
 * glass, which glows after dark, and the spots where lamps hang. The last
 * is for what is never seen: the lid over anything hollow that floats, which
 * the sea is not drawn through.
 */
export interface Site {
  ground: Ground;
  /** What is in flower and in fruit, at the time of year it is built for. */
  year: Year;
  solid: Form;
  growing: Growing;
  glass: Form;
  lamps: Vec[];
  /** What floats, set out for a sea at its middle height. */
  afloat: Form;
  dry: Form;
}

export const createSite = (ground: Ground, year: Year): Site => ({
  afloat: createForm(),
  dry: createForm(),
  glass: createForm(),
  ground,
  growing: createGrowing(),
  lamps: [],
  solid: createForm(),
  year,
});

/** A point on the map as a spot on the ground, at the ground's own height. */
export const onGround = (site: Site, point: Point, lift = 0): Vec => {
  const { x, z } = toGround(point);

  return [x, site.ground.heightAt(x, z) + lift, z];
};

/**
 * Something built about a spot of its own, to be set down on the island. It
 * has the same parts as a site, in its own measure.
 */
export interface Piece {
  solid: Form;
  glass: Form;
  lamps: Vec[];
}

export const createPiece = (): Piece => ({
  glass: createForm(),
  lamps: [],
  solid: createForm(),
});

/** Sets a piece down on the island, turned about the upright. */
export const setDown = (
  site: Site,
  piece: Piece,
  [x, y, z]: Vec,
  turn: number
): void => {
  const matrix = new Matrix4().makeRotationY(turn).setPosition(x, y, z);
  add(site.solid, piece.solid, matrix);
  add(site.glass, piece.glass, matrix);

  for (const lamp of piece.lamps) {
    const at = new Vector3(...lamp).applyMatrix4(matrix);
    site.lamps.push([at.x, at.y, at.z]);
  }
};

/**
 * The turn that sets a building down facing its front. A building is built
 * with its front to the north of its own middle, which is towards -z, and
 * with +x to the right of someone standing in it looking out.
 */
export const turnOf = (building: Building): number =>
  Math.atan2(-building.front.x, -building.front.y);
