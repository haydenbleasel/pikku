import { describe, expect, it } from "bun:test";

import {
  TRACK_HALF_WIDTH,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import { BED, METRES_PER_UNIT } from "../../../src/client/scene/island.ts";
import {
  COUNTER_AT,
  DESK_AT,
  GIFTS_AT,
  LETTERBOX_AT,
  OFFICE,
  OFFICE_FLOOR,
  PORCH_DEPTH,
  clearOf,
  fromBuilding,
  offStands,
} from "../../../src/client/scene/layout.ts";
import {
  LETTERBOX_TOP,
  LETTERS_SHOWN,
  letterboxForm,
} from "../../../src/client/scene/letterbox.ts";
import { LETTERBOX_PLACE } from "../../../src/world/gifts.ts";
import { PLACES } from "../../../src/world/map.ts";
import type { Point } from "../../../src/world/map.ts";

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/** How high the highest point of a form is. */
const topOf = (positions: readonly number[]): number => {
  let top = 0;

  for (let index = 1; index < positions.length; index += 3) {
    top = Math.max(top, positions[index] ?? 0);
  }

  return top;
};

/** How far out in front of the post a form reaches. */
const frontOf = (positions: readonly number[]): number => {
  let front = 0;

  for (let index = 2; index < positions.length; index += 3) {
    front = Math.max(front, positions[index] ?? 0);
  }

  return front;
};

describe("the letterbox", () => {
  it("has its flag down and its door shut with nothing in it", () => {
    const empty = letterboxForm(0);

    // Nothing stands higher than the top of the box.
    expect(topOf(empty.positions)).toBeCloseTo(LETTERBOX_TOP, 6);
  });

  it("has its flag up and its door open with something in it", () => {
    const empty = letterboxForm(0);
    const full = letterboxForm(1);

    expect(topOf(full.positions)).toBeGreaterThan(LETTERBOX_TOP + 0.05);
    expect(frontOf(full.positions)).toBeGreaterThan(
      frontOf(empty.positions) + 0.15
    );
  });

  it("shows a letter for each thing in it, up to a few", () => {
    const sizes = [1, 2, LETTERS_SHOWN, LETTERS_SHOWN + 6].map(
      (waiting) => letterboxForm(waiting).positions.length
    );

    expect(sizes[1]).toBeGreaterThan(sizes[0] ?? 0);
    expect(sizes[2]).toBeGreaterThan(sizes[1] ?? 0);
    expect(sizes[3]).toBe(sizes[2]);
  });

  it("is the same every time, and has a colour for every corner", () => {
    const form = letterboxForm(2);

    expect(letterboxForm(2)).toStrictEqual(form);
    expect(form.colours).toHaveLength(form.positions.length);
  });
});

describe("where the letterbox stands", () => {
  it("is at the Post Office, a few steps from where Pikku stands there", () => {
    const steps = apart(LETTERBOX_AT.at, PLACES.office) * METRES_PER_UNIT;

    expect(LETTERBOX_PLACE).toBe("office");
    expect(steps).toBeGreaterThan(2);
    expect(steps).toBeLessThan(5);
  });

  it("is out the front of the Post Office, off the end of its porch", () => {
    const off = clearOf(OFFICE_FLOOR, LETTERBOX_AT.at) * METRES_PER_UNIT;

    // Out past the porch's front edge, and along past its end.
    const pastTheEdge = fromBuilding(
      OFFICE,
      OFFICE.depth / 2 + PORCH_DEPTH,
      -OFFICE.width / 2
    );

    expect(off).toBeGreaterThan(0.6);
    expect(off).toBeLessThan(1.5);
    expect(LETTERBOX_AT.at.y).toBeGreaterThan(pastTheEdge.y);
    expect(LETTERBOX_AT.at.x).toBeGreaterThan(pastTheEdge.x);
  });

  it("is beside the track, and not on it", () => {
    const off = nearestOnTracks(LETTERBOX_AT.at).distance - TRACK_HALF_WIDTH;

    expect(off * METRES_PER_UNIT).toBeGreaterThan(0.5);
    expect(off * METRES_PER_UNIT).toBeLessThan(1.5);
  });

  it("is clear of the counter and the desk, of what Pikku kept and of where Pikku steps", () => {
    const fromWork = Math.min(
      apart(LETTERBOX_AT.at, COUNTER_AT),
      apart(LETTERBOX_AT.at, DESK_AT)
    );

    expect(fromWork * METRES_PER_UNIT).toBeGreaterThan(2);
    expect(
      apart(LETTERBOX_AT.at, GIFTS_AT[LETTERBOX_PLACE]) * METRES_PER_UNIT
    ).toBeGreaterThan(2);
    expect(offStands(LETTERBOX_AT.at) * METRES_PER_UNIT).toBeGreaterThan(2);
  });

  it("has its mouth towards the place, where Pikku comes up to it from", () => {
    expect(LETTERBOX_AT.facing).toStrictEqual(PLACES[LETTERBOX_PLACE]);
    expect(apart(LETTERBOX_AT.facing, LETTERBOX_AT.at)).toBeGreaterThan(10);
  });

  it("is no longer at the Hollow, by the bed", () => {
    const fromBed = Math.hypot(
      (LETTERBOX_AT.at.x - BED.x) / BED.radiusX,
      (LETTERBOX_AT.at.y - BED.y) / BED.radiusY
    );

    expect(fromBed).toBeGreaterThan(10);
    expect(apart(LETTERBOX_AT.at, PLACES.hollow)).toBeGreaterThan(300);
  });
});
