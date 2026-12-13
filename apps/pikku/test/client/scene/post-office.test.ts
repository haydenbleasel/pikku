import { describe, expect, it } from "bun:test";

import { Box3, Mesh, Object3D, Vector3 } from "three";

import { tuftsOn } from "../../../src/client/scene/grass.ts";
import {
  TRACK_HALF_WIDTH,
  createGround,
  inlandOf,
  nearestOnTracks,
} from "../../../src/client/scene/ground.ts";
import {
  METRES_PER_UNIT,
  toGround,
  toMap,
} from "../../../src/client/scene/island.ts";
import { keptAt } from "../../../src/client/scene/kept.ts";
import type { Form } from "../../../src/client/scene/kit.ts";
import {
  CAFE,
  COUNTER_AT,
  DESK_AT,
  GIFTS_AT,
  HAUNTS,
  LETTERBOX_AT,
  OFFICE,
  OFFICE_COUNTER,
  OFFICE_DESK,
  OFFICE_DOOR,
  OFFICE_FLOOR,
  OFFICE_LAMP_AT,
  OFFICE_STOOL,
  OUTLOOK,
  PORCH,
  PORCH_DEPTH,
  PORCH_POSTS,
  ROOFS,
  SEATS,
  SHED,
  SPOTS,
  STOOL_AT,
  WANDERS,
  clearOf,
  clearOfOfficeFront,
  fromBuilding,
} from "../../../src/client/scene/layout.ts";
import type { Stand } from "../../../src/client/scene/layout.ts";
import { lushAt } from "../../../src/client/scene/meadow.ts";
import { CUSHION, PAPER } from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { createPikku } from "../../../src/client/scene/pikku.ts";
import { TREES, fillIn } from "../../../src/client/scene/planting.ts";
import { buildPostOffice } from "../../../src/client/scene/post-office.ts";
import { isUnderRoof } from "../../../src/client/scene/rain.ts";
import { ANIMALS } from "../../../src/client/scene/roaming.ts";
import { cameraFor, offLine } from "../../../src/client/scene/sight.ts";
import { createSite } from "../../../src/client/scene/site.ts";
import { STOOL_HEIGHT, STOOL_RADIUS } from "../../../src/client/scene/stool.ts";
import { clearOfThings } from "../../../src/client/scene/things.ts";
import type { ActivityKind } from "../../../src/world/activities.ts";
import { PLACES } from "../../../src/world/map.ts";
import type { Point } from "../../../src/world/map.ts";
import { yearOf } from "../../../src/world/year.ts";

const ground = createGround();
const site = createSite(ground, yearOf(0));

buildPostOffice(site);

const apart = (one: Point, other: Point): number =>
  Math.hypot(one.x - other.x, one.y - other.y);

/** How high the ground is at a point on the map, as it is drawn. */
const groundAt = (point: Point): number => {
  const { x, z } = toGround(point);

  return ground.heightAt(x, z);
};

/** How high Pikku stands at a point on the map. */
const stoodAt = (point: Point): number => {
  const { x, z } = toGround(point);

  return ground.standingAt(x, z);
};

/** The Post Office's floor, which everything in it is measured up from. */
const FLOOR = stoodAt(OFFICE.at);

/** The front wall, as how far forward of the building's middle it is. */
const FRONT = OFFICE.depth / 2;

/** A span from the least of something to the most of it. */
type Span = readonly [number, number];

/** A corner of something built, measured from the Post Office itself. */
interface Corner {
  /** How far along the front it is, in map units, as `fromBuilding` has it. */
  across: number;
  /** How far out from the front wall it is, in map units. */
  out: number;
  /** How far above the floor it is, in metres. */
  up: number;
  colour: Rgb;
}

/** Where a point on the map is from the Post Office, across and out. */
const fromOffice = (point: Point) => {
  const dx = point.x - OFFICE.at.x;
  const dy = point.y - OFFICE.at.y;

  return {
    across: -dx * OFFICE.front.y + dy * OFFICE.front.x,
    out: dx * OFFICE.front.x + dy * OFFICE.front.y - FRONT,
  };
};

const cornersOf = ({ colours, positions }: Form): Corner[] => {
  const corners: Corner[] = [];

  for (let index = 0; index < positions.length; index += 3) {
    const [x = 0, y = 0, z = 0] = positions.slice(index, index + 3);
    const [red = 0, green = 0, blue = 0] = colours.slice(index, index + 3);

    corners.push({
      ...fromOffice(toMap(x, z)),
      colour: [red, green, blue],
      up: y - FLOOR,
    });
  }

  return corners;
};

/** Every corner of everything matte that the Post Office is built of. */
const BUILT = cornersOf(site.solid);

const within = (value: number, [least, most]: Span): boolean =>
  value >= least && value <= most;

/** A part of the Post Office: so far across, so far out and so far up. */
interface Part {
  across: Span;
  out: Span;
  up: Span;
}

/** The corners of what is built in one part of the Post Office. */
const builtIn = (part: Part): Corner[] =>
  BUILT.filter(
    (corner) =>
      within(corner.across, part.across) &&
      within(corner.out, part.out) &&
      within(corner.up, part.up)
  );

const spanOf = (values: readonly number[]): Span => [
  Math.min(...values),
  Math.max(...values),
];

/** Whether a corner is painted one colour of the palette, to a hair. */
const isColoured = ({ colour }: Corner, [red, green, blue]: Rgb): boolean =>
  Math.hypot(colour[0] - red, colour[1] - green, colour[2] - blue) < 1e-4;

/** The counter's slab, the door and the top of the desk, each as it is built. */
const COUNTER: Part = {
  across: [4.7, 13],
  out: [-0.5, 2.3],
  up: [0.47, 0.561],
};

const DOOR: Part = { across: [-3.5, 3.5], out: [0, 0.8], up: [0.7, 2] };
const DESK: Part = { across: [-13, -6], out: [0, 3], up: [0.5, 0.521] };

/** Beside the door: on the counter's side of it, and on the desk's. */
const BY_THE_DOOR = { out: [0.5, 4.5], up: [0.03, 0.7] } as const;

/** Stands in for a part of Pikku that is not there. */
const MISSING = new Object3D();

/** A good many moments of whatever Pikku is doing, half a minute of them. */
const MOMENTS = Array.from({ length: 80 }, (_, step) => step * 0.37);

/** Pikku, settled into one thing at one moment, and measured as it stands. */
const settledInto = (kind: ActivityKind, seconds: number) => {
  const pikku = createPikku();
  pikku.update({ kind, slope: 0, stance: "standing" }, seconds, 0);
  pikku.group.updateMatrixWorld(true);

  return pikku;
};

/**
 * How far Pikku reaches from the spot it is at while doing one thing, in
 * metres: ahead of it, behind it, to either side and up.
 */
const reachOf = (kind: ActivityKind) => {
  const reach = { ahead: 0, aside: 0, behind: 0, top: 0 };

  for (const seconds of MOMENTS) {
    const { group } = settledInto(kind, seconds);
    const room = new Box3().setFromObject(group, true);

    reach.ahead = Math.max(reach.ahead, room.max.x);
    reach.aside = Math.max(reach.aside, room.max.z, -room.min.z);
    reach.behind = Math.max(reach.behind, -room.min.x);
    reach.top = Math.max(reach.top, room.max.y);
  }

  return reach;
};

/** Every mesh a part of Pikku is drawn with. */
const meshesOf = (part: Object3D): Mesh[] => {
  const meshes: Mesh[] = [];

  part.traverse((piece) => {
    if (piece instanceof Mesh) {
      meshes.push(piece);
    }
  });

  return meshes;
};

/** How low a mesh comes anywhere past a line so far ahead, as it is posed. */
const lowestPast = (mesh: Mesh, past: number): number => {
  const corners = mesh.geometry.getAttribute("position");
  const corner = new Vector3();
  let lowest = Number.POSITIVE_INFINITY;

  for (let index = 0; index < corners.count; index += 1) {
    corner.fromBufferAttribute(corners, index);
    corner.applyMatrix4(mesh.matrixWorld);
    lowest = corner.x > past ? Math.min(lowest, corner.y) : lowest;
  }

  return lowest;
};

/**
 * How low Pikku's head comes anywhere past a line so far ahead of the spot
 * Pikku is at, in metres off what Pikku is on, while doing one thing.
 */
const headOver = (kind: ActivityKind, past: number): number =>
  Math.min(
    ...MOMENTS.flatMap((seconds) => {
      const [frame = MISSING] = settledInto(kind, seconds).group.children;
      // The head is the sixth part of Pikku, after the body and the legs.
      const head = frame.children.at(5) ?? MISSING;

      return meshesOf(head).map((mesh) => lowestPast(mesh, past));
    })
  );

/** The room something takes up about a stand, in metres from it. */
interface Room {
  /** From so far behind the stand to so far ahead of it. */
  along: Span;
  /** So far to either side. */
  aside: number;
  /** From so high off what Pikku stands on to so high. */
  up: Span;
}

const overlaps = (values: readonly number[], [least, most]: Span): boolean =>
  Math.max(...values) > least && Math.min(...values) < most;

/**
 * How many of the triangles the Post Office is built of come into a room
 * about a stand. Each is taken as the box it fits in, so one that only
 * passes near a corner of the room is counted too.
 */
const builtInto = (stand: Stand, room: Room): number => {
  const { positions } = site.solid;
  const reach = apart(stand.at, stand.facing);
  const ahead = (stand.facing.x - stand.at.x) / reach;
  const down = (stand.facing.y - stand.at.y) / reach;
  const on = stoodAt(stand.at);
  let found = 0;

  for (let index = 0; index < positions.length; index += 9) {
    const along: number[] = [];
    const aside: number[] = [];
    const up: number[] = [];

    for (let corner = index; corner < index + 9; corner += 3) {
      const [x = 0, y = 0, z = 0] = positions.slice(corner, corner + 3);
      const at = toMap(x, z);
      const dx = (at.x - stand.at.x) * METRES_PER_UNIT;
      const dy = (at.y - stand.at.y) * METRES_PER_UNIT;

      along.push(dx * ahead + dy * down);
      aside.push(-dx * down + dy * ahead);
      up.push(y - on);
    }

    const inTheRoom =
      overlaps(along, room.along) &&
      overlaps(aside, [-room.aside, room.aside]) &&
      overlaps(up, room.up);

    found += inTheRoom ? 1 : 0;
  }

  return found;
};

/** The four corners of the Post Office's floor, porch and all. */
const FLOOR_CORNERS: readonly Point[] = [-1, 1].flatMap((end) =>
  [-1, 1].map((side) =>
    fromBuilding(
      OFFICE_FLOOR,
      (end * OFFICE_FLOOR.depth) / 2,
      (side * OFFICE_FLOOR.width) / 2
    )
  )
);

/** A hair off the floor, so that the floor itself is not counted. */
const OFF_THE_FLOOR = 0.01;

const SORT = SPOTS.sort ?? { at: PLACES.office, facing: PLACES.office };
const WRITING = SPOTS.writing ?? { at: PLACES.office, facing: PLACES.office };

/** Everywhere Pikku stops at the Post Office, for the camera to look at. */
const STOPS: readonly Stand[] = [
  { at: PLACES.office, facing: OUTLOOK.office },
  SEATS.office,
  SORT,
  WRITING,
  WANDERS.office,
];

describe("where the Post Office stands", () => {
  it("is a little building, smaller than the Shed, with a porch as wide as it along its front", () => {
    expect([OFFICE.width, OFFICE.depth]).toStrictEqual([26, 18]);
    expect(OFFICE.width).toBeLessThan(SHED.width);
    expect(OFFICE.depth).toBeLessThan(SHED.depth);
    expect([PORCH.width, PORCH.depth]).toStrictEqual([26, PORCH_DEPTH]);
    expect(fromBuilding(PORCH, -PORCH.depth / 2, 0)).toStrictEqual(
      fromBuilding(OFFICE, FRONT, 0)
    );
  });

  it("is inland of the track, thirty or forty units back from the place, with its front to it", () => {
    const back = apart(OFFICE.at, PLACES.office);

    const towards =
      ((PLACES.office.x - OFFICE.at.x) * OFFICE.front.x +
        (PLACES.office.y - OFFICE.at.y) * OFFICE.front.y) /
      back;

    expect(back).toBeGreaterThanOrEqual(30);
    expect(back).toBeLessThanOrEqual(40);
    expect(towards).toBeCloseTo(1);
    expect(inlandOf(OFFICE.at)).toBeGreaterThan(inlandOf(PLACES.office) + 25);
  });

  it("has a floor under the building and the porch alike, clear of every track", () => {
    const nearest = Math.min(
      ...FLOOR_CORNERS.map((corner) => nearestOnTracks(corner).distance)
    );

    expect(OFFICE_FLOOR.depth).toBe(OFFICE.depth + PORCH_DEPTH);
    expect(clearOf(OFFICE_FLOOR, OFFICE.at)).toBe(0);
    expect(clearOf(OFFICE_FLOOR, PORCH.at)).toBe(0);
    // The track is as wide again as its half width, and the porch is off it.
    expect(nearest).toBeGreaterThan(TRACK_HALF_WIDTH + 4);
    expect(nearest).toBeLessThan(TRACK_HALF_WIDTH + 8);
  });

  it("stands where nothing else does: no other building, and no wall, bench or sign", () => {
    // The old wall that ran along here now begins east of the building.
    const offThings = Math.min(
      ...FLOOR_CORNERS.map((corner) => clearOfThings(corner)),
      clearOfThings(OFFICE_FLOOR.at)
    );

    expect(offThings).toBeGreaterThan(10);
    expect(
      Math.min(clearOf(SHED, OFFICE.at), clearOf(CAFE, OFFICE.at))
    ).toBeGreaterThan(200);
  });

  it("has nothing growing up through it: no tree near, and no grass on its floor", () => {
    const trees = TREES.filter((tree) => clearOf(OFFICE_FLOOR, tree) < 12);
    const tufts = tuftsOn().filter((tuft) => clearOf(OFFICE_FLOOR, tuft) < 2);

    expect(trees).toStrictEqual([]);
    expect(tufts).toStrictEqual([]);
    expect(lushAt(OFFICE_FLOOR.at)).toBe(0);
    // The meadow is worked out every few units and eased between, so there
    // is a trace of it at the very corners, and no tuft comes of it.
    expect(
      Math.max(...FLOOR_CORNERS.map((corner) => lushAt(corner)))
    ).toBeLessThan(0.05);
  });

  it("has no shrub against its floor, its letterbox or its lamp post", () => {
    const grown = createSite(ground, yearOf(0));
    fillIn(grown);

    const leaves = cornersOf(grown.growing).map(({ across, out }) =>
      fromBuilding(OFFICE, FRONT + out, across)
    );

    const onTheFloor = leaves.filter((leaf) => clearOf(OFFICE_FLOOR, leaf) < 1);

    const offFront = Math.min(
      ...leaves.map((leaf) => clearOfOfficeFront(leaf))
    );

    expect(leaves.length).toBeGreaterThan(1000);
    expect(onTheFloor).toStrictEqual([]);
    // A shrub is a metre across at the most, and none is planted within
    // four units of either: its leaves stop short of them.
    expect(offFront * METRES_PER_UNIT).toBeGreaterThan(0.4);
    expect(clearOfOfficeFront(LETTERBOX_AT.at)).toBe(0);
    expect(clearOfOfficeFront(OFFICE_LAMP_AT)).toBe(0);
  });

  it("keeps the rain off all that is done under its porch, and not off the track", () => {
    const dry = [
      SORT.at,
      WRITING.at,
      SEATS.office.at,
      COUNTER_AT,
      DESK_AT,
      STOOL_AT,
    ].filter((point) => isUnderRoof(point));

    expect(ROOFS).toContain(OFFICE);
    expect(ROOFS).toContain(PORCH);
    expect(dry).toHaveLength(6);
    expect(isUnderRoof(PLACES.office)).toBeFalsy();
    expect(isUnderRoof(LETTERBOX_AT.at)).toBeFalsy();
  });
});

describe("what lives at the Post Office", () => {
  it("is no animal: there is none to go over to and watch", () => {
    expect(HAUNTS.office).toBeUndefined();
    expect(ANIMALS.filter((animal) => animal.place === "office")).toStrictEqual(
      []
    );
  });
});

describe("the Post Office as it is built", () => {
  it("is walls as wide and as deep as its footprint, under a tiled roof with a ridge", () => {
    // The top of the walls, under the eaves.
    const walls = builtIn({
      across: [-13.01, 13.01],
      out: [-18.01, 0.01],
      up: [2.39, 2.41],
    });

    const [left, right] = spanOf(walls.map((corner) => corner.across));
    const [back, front] = spanOf(walls.map((corner) => corner.out));
    const roof = BUILT.filter((corner) => corner.up > 3);

    expect([right - left, front - back]).toStrictEqual([
      expect.closeTo(OFFICE.width),
      expect.closeTo(OFFICE.depth),
    ]);
    expect(front).toBeCloseTo(0);
    // The ridge runs along the middle of the building, over the eaves.
    expect(spanOf(roof.map((corner) => corner.up))[1]).toBeGreaterThan(3.3);
    expect(spanOf(roof.map((corner) => corner.out))[0]).toBeGreaterThan(-10);
    expect(spanOf(roof.map((corner) => corner.out))[1]).toBeLessThan(-8);
  });

  it("has a porch roof all along its front, over Pikku's head and out to the porch's edge", () => {
    const roof = builtIn({ across: [-16, 16], out: [1, 14], up: [1.6, 2.4] });
    const [nearWall, atEdge] = spanOf(roof.map((corner) => corner.out));
    const [left, right] = spanOf(roof.map((corner) => corner.across));

    expect(nearWall).toBeLessThan(3);
    expect(atEdge).toBeGreaterThan(PORCH_DEPTH);
    expect(left).toBeLessThan(-13);
    expect(right).toBeGreaterThan(13);
    expect(spanOf(roof.map((corner) => corner.up))[0]).toBeGreaterThan(
      reachOf("idle").top + 0.5
    );
  });

  it("stands its porch on a post at each front corner, and on nothing in between", () => {
    const corners = [-1, 1].map((side) =>
      fromBuilding(OFFICE, FRONT + PORCH_DEPTH, (side * OFFICE.width) / 2)
    );

    const offCorner = PORCH_POSTS.map((post, index) =>
      apart(post, corners[index] ?? post)
    );

    // Between the posts, from Pikku's knees to over its head, there is air.
    const between = builtIn({
      across: [-12.2, 12.2],
      out: [5, PORCH_DEPTH - 1.2],
      up: [0.25, 1.55],
    });

    expect(PORCH_POSTS).toHaveLength(2);
    expect(Math.max(...offCorner)).toBeLessThan(1);
    expect(PORCH_POSTS.map((post) => clearOf(PORCH, post))).toStrictEqual([
      0, 0,
    ]);
    expect(between).toStrictEqual([]);
  });

  it("has the counter at one end of the porch, the door in the middle and the desk at the other", () => {
    const [counterFrom] = spanOf(builtIn(COUNTER).map((each) => each.across));
    const [doorFrom, doorTo] = spanOf(builtIn(DOOR).map((each) => each.across));
    const [, deskTo] = spanOf(builtIn(DESK).map((each) => each.across));

    expect(OFFICE_DOOR.across).toBe(0);
    expect((doorFrom + doorTo) / 2).toBeCloseTo(0);
    // Half a metre and more of wall either side of the door.
    expect(counterFrom - doorTo).toBeGreaterThan(2);
    expect(doorFrom - deskTo).toBeGreaterThan(2);
    expect(OFFICE_COUNTER.across).toBeGreaterThan(-OFFICE_DESK.across - 2);
  });

  it("has a counter to serve from, out from the hatch, with scales and a hand stamp on it", () => {
    const slab = builtIn(COUNTER);
    const [from, to] = spanOf(slab.map((corner) => corner.across));
    const [, top] = spanOf(slab.map((corner) => corner.up));

    const onIt = builtIn({
      across: [from, to],
      out: [0, OFFICE_COUNTER.out],
      up: [top + OFF_THE_FLOOR, 1],
    });

    expect((from + to) / 2).toBeCloseTo(OFFICE_COUNTER.across);
    expect(spanOf(slab.map((corner) => corner.out))[1]).toBeCloseTo(
      OFFICE_COUNTER.out
    );
    expect(top).toBeCloseTo(0.56);
    expect(COUNTER_AT).toStrictEqual(
      fromBuilding(OFFICE, FRONT + OFFICE_COUNTER.out, OFFICE_COUNTER.across)
    );
    // The scales, the stamp and a pile of letters, and nothing a metre high.
    expect(onIt.length).toBeGreaterThan(300);
  });

  it("has pigeonholes behind the counter, with letters in some of them", () => {
    const rack = builtIn({
      across: [OFFICE_COUNTER.across - 3.3, OFFICE_COUNTER.across + 3.3],
      out: [-0.6, 0.5],
      up: [0.9, 1.7],
    });

    const letters = rack.filter((corner) => isColoured(corner, PAPER));

    expect(rack.length).toBeGreaterThan(300);
    expect(letters.length).toBeGreaterThan(0);
    expect(letters.length).toBeLessThan(rack.length);
  });

  it("has a sack of post on one side of the door and a parcel on the other, neither higher than the counter", () => {
    const sack = builtIn({ ...BY_THE_DOOR, across: [2.3, 5.7] });
    const parcel = builtIn({ ...BY_THE_DOOR, across: [-5.7, -2.3] });
    const [, sackTop] = spanOf(sack.map((corner) => corner.up));
    const [, parcelTop] = spanOf(parcel.map((corner) => corner.up));

    expect(sack.length).toBeGreaterThan(100);
    expect(parcel.length).toBeGreaterThan(50);
    expect(sackTop).toBeGreaterThan(0.4);
    expect(sackTop).toBeLessThan(0.57);
    expect(parcelTop).toBeLessThan(0.3);
  });

  it("has a writing desk against the wall, with a page, an inkwell and a quill on it", () => {
    const top = builtIn(DESK);
    const [from, to] = spanOf(top.map((corner) => corner.across));

    const onIt = builtIn({
      across: [from, to],
      out: [0, OFFICE_DESK.out],
      up: [0.521, 1],
    });

    expect((from + to) / 2).toBeCloseTo(OFFICE_DESK.across);
    expect(spanOf(top.map((corner) => corner.out))).toStrictEqual([
      0,
      OFFICE_DESK.out,
    ]);
    expect(DESK_AT).toStrictEqual(
      fromBuilding(OFFICE, FRONT + OFFICE_DESK.out / 2, OFFICE_DESK.across)
    );
    expect(onIt.length).toBeGreaterThan(100);
    expect(onIt.some((corner) => isColoured(corner, PAPER))).toBeTruthy();
  });

  it("has a stool before the desk, low and broad, for Pikku to sit on", () => {
    const { across, out } = fromOffice(STOOL_AT);

    const seat = BUILT.filter(
      (corner) =>
        Math.abs(corner.up - STOOL_HEIGHT) < 1e-6 &&
        Math.hypot(corner.across - across, corner.out - out) < 3
    );

    const rim = Math.max(
      ...seat.map(
        (corner) =>
          Math.hypot(corner.across - across, corner.out - out) * METRES_PER_UNIT
      )
    );

    expect([across, out]).toStrictEqual([
      expect.closeTo(OFFICE_STOOL.across),
      expect.closeTo(OFFICE_STOOL.out),
    ]);
    expect(seat.length).toBeGreaterThan(0);
    expect(rim).toBeCloseTo(STOOL_RADIUS);
    expect(out - STOOL_RADIUS / METRES_PER_UNIT).toBeGreaterThan(
      OFFICE_DESK.out
    );
  });

  it("hangs a blue sign with a letter on it over the way in, from the front of the porch", () => {
    const board = BUILT.filter((corner) => isColoured(corner, CUSHION));
    const [boardFrom, boardTo] = spanOf(board.map((corner) => corner.across));
    const [foot, head] = spanOf(board.map((corner) => corner.up));

    const letter = BUILT.filter(
      (corner) =>
        isColoured(corner, PAPER) &&
        within(corner.across, [boardFrom, boardTo]) &&
        within(corner.up, [foot, head]) &&
        corner.out > PORCH_DEPTH - 2
    );

    expect((boardFrom + boardTo) / 2).toBeCloseTo(OFFICE_DOOR.across);
    expect(spanOf(board.map((corner) => corner.out))[0]).toBeGreaterThan(
      PORCH_DEPTH - 1.5
    );
    // Over Pikku's head, and under the beam it hangs from.
    expect(foot).toBeGreaterThan(reachOf("idle").top + 0.2);
    expect(head).toBeLessThan(1.7);
    expect(letter.length).toBeGreaterThan(0);
  });
});

describe("the lamp at the Post Office", () => {
  const [lamp = [0, 0, 0]] = site.lamps;
  const hung = toMap(lamp[0], lamp[2]);

  it("is one lamp on a post beside the track, off the end of the porch", () => {
    const off = nearestOnTracks(OFFICE_LAMP_AT).distance;

    expect(site.lamps).toHaveLength(1);
    expect(off).toBeGreaterThan(TRACK_HALF_WIDTH + 1);
    expect(off).toBeLessThan(TRACK_HALF_WIDTH + 4);
    expect(clearOf(OFFICE_FLOOR, OFFICE_LAMP_AT)).toBeGreaterThan(4);
    expect(inlandOf(OFFICE_LAMP_AT)).toBeGreaterThan(20);
  });

  it("is hung out over the edge of the track, higher than Pikku's head", () => {
    const over = lamp[1] - groundAt(hung);

    expect(apart(hung, OFFICE_LAMP_AT) * METRES_PER_UNIT).toBeCloseTo(0.5);
    expect(nearestOnTracks(hung).distance).toBeLessThan(
      nearestOnTracks(OFFICE_LAMP_AT).distance - 2
    );
    expect(over).toBeGreaterThan(reachOf("walking").top + 0.4);
    expect(over).toBeLessThan(2.4);
    expect(site.glass.positions.length).toBeGreaterThan(0);
  });

  it("stands on the far side of the porch from the letterbox", () => {
    const post = fromOffice(OFFICE_LAMP_AT);
    const box = fromOffice(LETTERBOX_AT.at);

    expect(post.across).toBeGreaterThan(OFFICE.width / 2 + 4);
    expect(box.across).toBeLessThan(-(OFFICE.width / 2 + 3));
    expect(post.out).toBeGreaterThan(PORCH_DEPTH);
  });
});

describe("where Pikku goes at the Post Office", () => {
  it("stands under the porch at the counter to sort the post, with its nose at the counter's edge", () => {
    const { ahead } = reachOf("sort");
    const toEdge = apart(SORT.at, COUNTER_AT) * METRES_PER_UNIT;

    expect(SORT.facing).toStrictEqual(COUNTER_AT);
    expect(fromOffice(SORT.at).across).toBe(OFFICE_COUNTER.across);
    expect(clearOf(PORCH, SORT.at)).toBe(0);
    expect(toEdge).toBeGreaterThan(ahead);
    expect(toEdge).toBeLessThan(ahead + 0.1);
  });

  it("sits on the stool to write, all of it on the seat, with the desk before it", () => {
    const { behind } = reachOf("writing");
    const back = apart(WRITING.at, STOOL_AT) * METRES_PER_UNIT;

    expect(WRITING.facing).toStrictEqual(DESK_AT);
    expect(fromOffice(WRITING.at).across).toBe(OFFICE_DESK.across);
    expect(fromOffice(WRITING.at).out).toBeLessThan(OFFICE_STOOL.out);
    // The middle of the seat is a little behind the spot Pikku is at, which
    // is under its shoulders: its rump comes just inside the rim.
    expect(behind - back).toBeLessThan(STOOL_RADIUS);
    expect(behind - back).toBeGreaterThan(STOOL_RADIUS - 0.1);
  });

  it("has its nose over the page as it writes, and its chin clear of the desk", () => {
    const { ahead } = reachOf("writing");

    const toEdge =
      (fromOffice(WRITING.at).out - OFFICE_DESK.out) * METRES_PER_UNIT;

    const chin = headOver("writing", toEdge) + STOOL_HEIGHT;
    const [, deskTop] = spanOf(builtIn(DESK).map((corner) => corner.up));

    expect(toEdge).toBeGreaterThan(0.3);
    expect(ahead - toEdge).toBeGreaterThan(0.15);
    expect(ahead - toEdge).toBeLessThan(0.4);
    expect(chin).toBeGreaterThan(deskTop + 0.03);
  });

  it("sits by the door with nothing to do, under the porch and side-on to the track", () => {
    const seat = SEATS.office;

    const outwards =
      (seat.facing.x - seat.at.x) * OFFICE.front.x +
      (seat.facing.y - seat.at.y) * OFFICE.front.y;

    expect(clearOf(PORCH, seat.at)).toBe(0);
    expect(Math.abs(fromOffice(seat.at).across)).toBeLessThan(3);
    expect(outwards).toBeCloseTo(0);
    // It looks along the porch to the end the letterbox is at.
    expect(fromOffice(seat.facing).across).toBeLessThan(
      fromOffice(LETTERBOX_AT.at).across
    );
  });

  it("has nothing built where Pikku stands at the counter or sits by the door", () => {
    const sorting = reachOf("sort");
    const waiting = reachOf("waiting");

    const atCounter = builtInto(SORT, {
      along: [-sorting.behind, sorting.ahead],
      aside: sorting.aside,
      up: [OFF_THE_FLOOR, sorting.top],
    });

    const byDoor = builtInto(SEATS.office, {
      along: [-waiting.behind, waiting.ahead],
      aside: waiting.aside,
      up: [OFF_THE_FLOOR, waiting.top],
    });

    expect(stoodAt(SORT.at)).toBe(FLOOR);
    expect(stoodAt(SEATS.office.at)).toBe(FLOOR);
    expect(atCounter).toBe(0);
    expect(byDoor).toBe(0);
  });

  it("has nothing built where Pikku sits to write, but the stool under it and the desk under its chin", () => {
    const writing = reachOf("writing");

    const toEdge =
      (fromOffice(WRITING.at).out - OFFICE_DESK.out) * METRES_PER_UNIT;

    const body = builtInto(WRITING, {
      along: [-writing.behind, toEdge - OFF_THE_FLOOR],
      aside: writing.aside,
      up: [OFF_THE_FLOOR, writing.top],
    });

    const head = builtInto(WRITING, {
      along: [toEdge, writing.ahead],
      aside: 0.2,
      up: [headOver("writing", toEdge), writing.top],
    });

    expect(stoodAt(WRITING.at) - FLOOR).toBeCloseTo(STOOL_HEIGHT);
    expect(body).toBe(0);
    expect(head).toBe(0);
  });

  it("is looked at from outside, with no post, lamp or letterbox between the camera and Pikku", () => {
    const standing = [...PORCH_POSTS, OFFICE_LAMP_AT, LETTERBOX_AT.at];

    const indoors = STOPS.filter(
      (stop) => clearOf(OFFICE_FLOOR, cameraFor(stop)) < 5
    );

    const hidden = STOPS.filter((stop) =>
      standing.some((thing) => offLine(thing, cameraFor(stop), stop.at) < 3.5)
    );

    expect(indoors).toStrictEqual([]);
    expect(hidden).toStrictEqual([]);
  });

  it("is never looked at from behind the front wall, which would stand in the way", () => {
    const behind = STOPS.filter((stop) => fromOffice(cameraFor(stop)).out < 5);

    expect(behind).toStrictEqual([]);
  });
});

describe("what Pikku kept at the Post Office", () => {
  const kept = keptAt(
    ground,
    Array.from({ length: 6 }, (_, index) => ({
      id: `kept-${index}`,
      kind: index % 2 === 0 ? ("note" as const) : ("picture" as const),
      place: "office" as const,
      state: "kept" as const,
    }))
  ).map(({ x, z }) => toMap(x, z));

  it("lies in the open at the end of the building, off its floor and off the track", () => {
    const onTheFloor = kept.filter((at) => clearOf(OFFICE_FLOOR, at) < 2);
    const inTheRoad = kept.filter((at) => nearestOnTracks(at).distance < 12);

    expect(kept).toHaveLength(6);
    expect(onTheFloor).toStrictEqual([]);
    expect(inTheRoad).toStrictEqual([]);
    expect(clearOf(OFFICE_FLOOR, GIFTS_AT.office)).toBeLessThan(10);
  });

  it("is round the corner from the letterbox, and out of Pikku's way under the porch", () => {
    const fromBox = Math.min(
      ...kept.map((at) => apart(at, LETTERBOX_AT.at) * METRES_PER_UNIT)
    );

    expect(fromBox).toBeGreaterThan(2);
    expect(fromOffice(GIFTS_AT.office).out).toBeLessThan(0);
    expect(fromOffice(GIFTS_AT.office).across).toBeLessThan(-OFFICE.width / 2);
  });
});
