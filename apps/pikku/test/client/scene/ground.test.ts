import { describe, expect, it } from "bun:test";

import { BED_AT } from "../../../src/client/scene/bed.ts";
import {
  POOL_LEVEL,
  createGround,
  heightAt,
  inlandOf,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import {
  JETTY,
  METRES_PER_UNIT,
  POOL,
  onJetty,
  toGround,
  toMap,
} from "../../../src/client/scene/island.ts";
import {
  OFFICE,
  OFFICE_FLOOR,
  PARASOL,
  SEATS,
  SHELTER,
  SPOTS,
  STOOL_AT,
  TOWEL_AT,
  fromBuilding,
} from "../../../src/client/scene/layout.ts";
import { TAU } from "../../../src/client/scene/maths.ts";
import { STOOL_HEIGHT } from "../../../src/client/scene/stool.ts";
import { PLACES, PLACE_IDS, TRACK_LINES } from "../../../src/world/map.ts";
import type { Point } from "../../../src/world/map.ts";

/** A track is never steeper than this, as rise over run. */
const STEEPEST_TRACK = 0.4;

/** How far above the sea a track has to keep, in metres. */
const DRY = 0.4;

const ground = createGround();

/** How high Pikku stands at a point on the map. */
const stoodAt = (point: Point): number => {
  const { x, z } = toGround(point);

  return ground.standingAt(x, z);
};

describe("the lie of the land", () => {
  it("puts the map's middle at the middle of the ground", () => {
    expect(toGround({ x: 500, y: 340 })).toStrictEqual({ x: 0, z: 0 });
    expect(toMap(20, -10)).toStrictEqual({ x: 600, y: 290 });
  });

  it("has every place on dry land", () => {
    const dry = PLACE_IDS.filter((id) => heightAt(PLACES[id]) > DRY);

    expect(dry).toStrictEqual([...PLACE_IDS]);
  });

  it("keeps every track out of the water", () => {
    const wet = TRACK_LINES.flatMap((track) =>
      track.points.filter((point) => heightAt(point) < DRY)
    );

    expect(wet).toStrictEqual([]);
  });

  it("has no track too steep to amble up", () => {
    const slopes = TRACK_LINES.flatMap((track) =>
      track.points.slice(1).map((point, index) => {
        const before = track.points[index] ?? point;

        const run =
          Math.hypot(point.x - before.x, point.y - before.y) * METRES_PER_UNIT;

        return Math.abs(heightAt(point) - heightAt(before)) / run;
      })
    );

    expect(Math.max(...slopes)).toBeLessThan(STEEPEST_TRACK);
  });

  it("puts the Lookout at the top of the island", () => {
    const heights = PLACE_IDS.map((id) => heightAt(PLACES[id]));

    expect(heightAt(PLACES.lookout)).toBe(Math.max(...heights));
    expect(heightAt(PLACES.lookout)).toBeGreaterThan(6);
  });
});

describe("the tracks across the land", () => {
  it("run right up to every place", () => {
    const short = PLACE_IDS.map((id) => {
      const { at, distance } = nearestOnTracks(PLACES[id]);

      return Math.max(
        distance,
        Math.hypot(at.x - PLACES[id].x, at.y - PLACES[id].y)
      );
    });

    expect(Math.max(...short)).toBeCloseTo(0);
  });

  it("are as far from a point as the nearest spot on any of them is", () => {
    const adrift = { x: -120, y: 80 };
    const nearest = nearestOnTracks(adrift);

    const others = TRACK_LINES.flatMap((track) =>
      track.points.map((point) =>
        Math.hypot(point.x - adrift.x, point.y - adrift.y)
      )
    );

    expect(nearest.distance).toBeCloseTo(
      Math.hypot(nearest.at.x - adrift.x, nearest.at.y - adrift.y)
    );
    expect(nearest.distance).toBeGreaterThan(100);
    expect(nearest.distance).toBeLessThanOrEqual(Math.min(...others));
    expect(nearestOnTracks(nearest.at).distance).toBeCloseTo(0);
  });

  it("are met square on from a point beside the middle of a stretch", () => {
    const [track] = TRACK_LINES;
    const [from, to] = track?.points ?? [];
    const start = from ?? { x: 0, y: 0 };
    const end = to ?? { x: 1, y: 0 };
    const long = Math.hypot(end.x - start.x, end.y - start.y);
    const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };

    // A step to one side of the middle of the first stretch of a track.
    const beside = {
      x: middle.x - ((end.y - start.y) / long) * 0.5,
      y: middle.y + ((end.x - start.x) / long) * 0.5,
    };

    const nearest = nearestOnTracks(beside);

    expect(long).toBeGreaterThan(0);
    expect(nearest.distance).toBeCloseTo(0.5);
    expect(nearest.at.x).toBeCloseTo(middle.x);
    expect(nearest.at.y).toBeCloseTo(middle.y);
  });
});

describe("the water's edge", () => {
  it("goes under the sea just past the shore, and deeper further out", () => {
    const near = heightAt({ x: 915, y: 400 });
    const far = heightAt({ x: 960, y: 400 });

    expect(inlandOf({ x: 915, y: 400 })).toBeLessThan(0);
    expect(near).toBeLessThan(0);
    expect(far).toBeLessThan(near);
  });

  it("lets the Cove's sand run into the water with no step", () => {
    const beach = heightAt({ x: 300, y: 560 });
    const wading = heightAt({ x: 300, y: 590 });

    expect(beach).toBeGreaterThan(0);
    expect(beach).toBeLessThan(0.5);
    expect(wading).toBeLessThan(-0.15);
    expect(wading).toBeGreaterThan(-0.7);
  });

  it("holds the pool's water in its bed", () => {
    const rim = heightAt({ x: POOL.x, y: POOL.y - POOL.radiusY * 1.2 });

    expect(heightAt(POOL)).toBeLessThan(POOL_LEVEL - 0.3);
    expect(rim).toBeGreaterThan(POOL_LEVEL);
  });
});

describe("the ground as it is drawn", () => {
  it("is as high as the land it is made from", () => {
    const off = PLACE_IDS.map((id) => {
      const spot = toGround(PLACES[id]);

      return Math.abs(ground.heightAt(spot.x, spot.z) - heightAt(PLACES[id]));
    });

    expect(Math.max(...off)).toBeLessThan(0.08);
  });

  it("stands Pikku on the jetty's planks, over the water", () => {
    const end = toGround(onJetty(JETTY.length - 10, 0));
    const beside = toGround(onJetty(JETTY.length - 10, JETTY.halfWidth + 6));

    expect(ground.standingAt(end.x, end.z)).toBe(JETTY.deck);
    expect(ground.heightAt(end.x, end.z)).toBeLessThan(-1);
    expect(ground.standingAt(beside.x, beside.z)).toBeLessThan(-1);
  });

  it("lays Pikku on the bed in the Hollow, and not on the earth under it", () => {
    const bed = toGround(BED_AT);
    const beside = toGround({ x: BED_AT.x + 20, y: BED_AT.y });

    expect(ground.standingAt(bed.x, bed.z)).toBeGreaterThan(
      ground.heightAt(bed.x, bed.z) + 0.1
    );
    expect(ground.standingAt(beside.x, beside.z)).toBe(
      ground.heightAt(beside.x, beside.z)
    );
  });

  it("has Pikku step up to the shelter's floor at the Lookout from the lower ground beside it", () => {
    const inside = toGround(SHELTER.at);
    const near = toGround(fromBuilding(SHELTER, 0, -(SHELTER.width / 2 + 1)));

    const further = toGround(
      fromBuilding(SHELTER, 0, -(SHELTER.width / 2 + 2))
    );

    const floor = ground.standingAt(inside.x, inside.z);
    const step = ground.standingAt(near.x, near.z);

    expect(floor).toBeGreaterThan(ground.heightAt(near.x, near.z) + 0.2);
    // One unit of the map out from its edge, Pikku is part of the way up.
    expect(step).toBeGreaterThan(ground.heightAt(near.x, near.z) + 0.1);
    expect(step).toBeLessThan(floor - 0.1);
    expect(ground.standingAt(further.x, further.z)).toBeLessThan(step);
  });

  it("is levelled for the Post Office, with a floor a small step up that no ground comes through", () => {
    const corners = [-1, 1].flatMap((end) =>
      [-1, 1].map((side) =>
        toGround(
          fromBuilding(
            OFFICE_FLOOR,
            (end * OFFICE_FLOOR.depth) / 2,
            (side * OFFICE_FLOOR.width) / 2
          )
        )
      )
    );

    const under = corners.map(({ x, z }) => ground.heightAt(x, z));
    const stood = corners.map(({ x, z }) => ground.standingAt(x, z));
    const middle = toGround(OFFICE.at);
    const floor = ground.standingAt(middle.x, middle.z);

    expect(Math.max(...under) - Math.min(...under)).toBeLessThan(0.02);
    expect(stood).toStrictEqual(stood.map(() => floor));
    // Higher than a paving stone is thick, and lower than Pikku's knee.
    expect(floor - Math.max(...under)).toBeGreaterThan(0.06);
    expect(floor - Math.min(...under)).toBeLessThan(0.12);
  });

  it("has Pikku step up onto the Post Office's floor from the ground in front of its porch", () => {
    const front = OFFICE_FLOOR.depth / 2;
    const inside = toGround(fromBuilding(OFFICE_FLOOR, front - 2, 0));
    const near = toGround(fromBuilding(OFFICE_FLOOR, front + 1, 0));
    const beyond = toGround(fromBuilding(OFFICE_FLOOR, front + 3, 0));
    const floor = ground.standingAt(inside.x, inside.z);
    const step = ground.standingAt(near.x, near.z);

    expect(step).toBeGreaterThan(ground.heightAt(near.x, near.z));
    expect(step).toBeLessThan(floor);
    expect(ground.standingAt(beyond.x, beyond.z)).toBe(
      ground.heightAt(beyond.x, beyond.z)
    );
  });

  it("sits Pikku on the stool at the Post Office's desk, level, and on the floor everywhere else under the porch", () => {
    const floor = stoodAt(OFFICE.at);
    const writing = SPOTS.writing ?? { at: STOOL_AT, facing: STOOL_AT };
    // As far ahead of Pikku and behind as the ground is felt for its lean.
    const felt = 0.4 / METRES_PER_UNIT;

    const along = [-felt, 0, felt].map((step) =>
      stoodAt({ x: writing.at.x, y: writing.at.y + step })
    );

    expect(stoodAt(STOOL_AT) - floor).toBeCloseTo(STOOL_HEIGHT);
    expect(along).toStrictEqual(along.map(() => stoodAt(STOOL_AT)));
    expect(stoodAt(SPOTS.sort?.at ?? STOOL_AT)).toBe(floor);
    expect(stoodAt(SEATS.office.at)).toBe(floor);
  });

  it("is level under the towel at the Cove, though the sand about it slopes to the sea", () => {
    const pole = toGround(PARASOL.at);
    const towel = toGround(TOWEL_AT);
    const level = ground.heightAt(towel.x, towel.z);

    // A ring a little past the towel's corners, which Pikku lies well within.
    const off = Array.from({ length: 24 }, (_, step) => {
      const round = (step / 24) * TAU;

      return Math.abs(
        ground.heightAt(
          towel.x + Math.cos(round) * 1.2,
          towel.z + Math.sin(round) * 1.2
        ) - level
      );
    });

    const above = heightAt({ x: TOWEL_AT.x, y: TOWEL_AT.y - 40 });
    const below = heightAt({ x: TOWEL_AT.x, y: TOWEL_AT.y + 40 });

    expect(Math.max(...off)).toBeLessThan(0.001);
    expect(ground.heightAt(pole.x, pole.z)).toBeCloseTo(level, 3);
    expect(above - below).toBeGreaterThan(1);
  });

  it("folds no triangle over to face down, however far its corners are jostled", () => {
    const folded = ground.triangles.filter(
      ([a, b, c]) => (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z) <= 0
    );

    expect(ground.triangles.length).toBeGreaterThan(40_000);
    expect(folded).toStrictEqual([]);
  });

  it("is the open seabed far past the edge of the map", () => {
    expect(ground.heightAt(5000, 5000)).toBeLessThan(-4);
  });
});
