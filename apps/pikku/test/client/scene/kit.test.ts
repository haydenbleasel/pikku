import { describe, expect, it } from "bun:test";

import {
  createForm,
  facingUp,
  triangle,
} from "../../../src/client/scene/kit.ts";
import type { Form } from "../../../src/client/scene/kit.ts";
import { CUSHION } from "../../../src/client/scene/palette.ts";

const CORNER = 3;
const FACET = CORNER * 3;

/** How far up each facet of a form faces: more than 0 is towards the sky. */
const upOf = (form: Form): number[] => {
  const ups: number[] = [];

  for (let index = 0; index < form.positions.length; index += FACET) {
    const [ax = 0, , az = 0, bx = 0, , bz = 0, cx = 0, , cz = 0] =
      form.positions.slice(index, index + FACET);

    ups.push((bz - az) * (cx - ax) - (bx - ax) * (cz - az));
  }

  return ups;
};

describe("the building kit", () => {
  it("turns every facet of a top to face the sky", () => {
    const top = createForm();
    triangle(top, [0, 0, 0], [0, 0, 1], [1, 0, 0], CUSHION);
    triangle(top, [0, 1, 0], [1, 1, 0], [0, 1, 1], CUSHION);
    triangle(top, [2, 0, 0], [3, 0.4, 0], [2, 0.1, 1], CUSHION);

    const turned = facingUp(top);

    expect(upOf(top).some((up) => up < 0)).toBeTruthy();
    expect(upOf(turned).every((up) => up > 0)).toBeTruthy();
    expect(turned.positions).toHaveLength(top.positions.length);
    expect(turned.colours).toStrictEqual(top.colours);
  });
});
