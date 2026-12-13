import { describe, expect, it } from "bun:test";

import { BED_AT, BED_RADIUS } from "../../../src/client/scene/bed.ts";
import { nearestOnTracks } from "../../../src/client/scene/ground.ts";
import { METRES_PER_UNIT } from "../../../src/client/scene/island.ts";
import {
  COVERS,
  ROOFS,
  TARP,
  clearOf,
  fromBuilding,
} from "../../../src/client/scene/layout.ts";
import { clearOfCovers, lushAt } from "../../../src/client/scene/meadow.ts";
import { TREES } from "../../../src/client/scene/planting.ts";

/** How far a pole's rope is pegged out past the tarp's edge, in map units. */
const ROPED = 6;

const CORNERS = [-1, 1].flatMap((end) =>
  [-1, 1].map((side) =>
    fromBuilding(TARP, (end * TARP.depth) / 2, (side * TARP.width) / 2)
  )
);

describe("the camp in the Hollow", () => {
  it("pitches the tarp over the whole of the bed, with room to spare", () => {
    const reach = BED_RADIUS / METRES_PER_UNIT;

    const rim = [0, 1, 2, 3].map((quarter) => ({
      x: BED_AT.x + Math.cos((quarter * Math.PI) / 2) * reach,
      y: BED_AT.y + Math.sin((quarter * Math.PI) / 2) * reach,
    }));

    expect(rim.map((point) => clearOf(TARP, point))).toStrictEqual([
      0, 0, 0, 0,
    ]);
    expect(TARP.front).toStrictEqual({ x: 0, y: 1 });
    expect(TARP.at.y).toBeGreaterThan(BED_AT.y);
  });

  it("keeps its poles and pegs off the tracks", () => {
    const nearest = Math.min(
      ...CORNERS.map((corner) => nearestOnTracks(corner).distance)
    );

    expect(nearest).toBeGreaterThan(ROPED + 2);
  });

  it("counts as a cover, which the rain stays off", () => {
    expect(COVERS).toContain(TARP);
    expect(ROOFS).toContain(TARP);
    expect(clearOfCovers(BED_AT)).toBe(0);
    expect(clearOfCovers({ x: 20, y: 20 })).toBeGreaterThan(100);
  });

  it("has no grass under it, and no tree through it", () => {
    const mat = fromBuilding(TARP, 6, 1.5);
    const crowded = TREES.filter((tree) => clearOfCovers(tree) < 10);

    expect(lushAt(mat)).toBe(0);
    expect(lushAt(TARP.at)).toBe(0);
    expect(crowded).toStrictEqual([]);
  });
});
