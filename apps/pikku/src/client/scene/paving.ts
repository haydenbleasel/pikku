import type { Point } from "../../world/map.ts";
import { PLACES, PLACE_IDS, TRACK_LINES } from "../../world/map.ts";
import { hashUnit } from "../../world/random.ts";
import { coveShare, heightAt, inlandOf } from "./ground.ts";
import type { Ground } from "./ground.ts";
import { METRES_PER_UNIT, toGround } from "./island.ts";
import type { Outline, Vec } from "./kit.ts";
import { LONGEST, ledge, ledgeOutline } from "./props.ts";
import { isInside, overlap } from "./shapes.ts";
import type { Site } from "./site.ts";

/**
 * The island's paving: the flat stones laid along the tracks and about each
 * place. They are worked out once, so that anything set down on the island
 * can ask whether a stone lies under it.
 */

const between = (low: number, high: number, chance: number): number =>
  low + (high - low) * chance;

interface Paver {
  at: Point;
  /** Its radius, how thick it is over its foot, and how far it is sunk. */
  size: Vec;
  seed: number;
}

/** How far apart the pavers on a track are, in map units. */
const PAVER_GAP = 7;

/** A track steeper than this is left as bare worn ground. */
const PAVED_SLOPE = 0.1;

/** How far down into the ground a paving stone goes, in metres. */
const SUNK = 0.3;

const alongTracks = (): Paver[] => {
  const pavers: Paver[] = [];

  for (const [line, track] of TRACK_LINES.entries()) {
    let since = PAVER_GAP / 2;

    for (const [index, at] of track.points.entries()) {
      const before = track.points[index - 1];

      if (before) {
        const run = Math.hypot(at.x - before.x, at.y - before.y) || 1;
        since += run;

        const slope =
          Math.abs(heightAt(at) - heightAt(before)) / (run * METRES_PER_UNIT);

        if (since >= PAVER_GAP && slope < PAVED_SLOPE && coveShare(at) < 0.4) {
          since = 0;
          const seed = line * 1000 + index;
          const aside = (hashUnit(seed, 1) - 0.5) * 5;

          pavers.push({
            at: {
              x: at.x - ((at.y - before.y) / run) * aside,
              y: at.y + ((at.x - before.x) / run) * aside,
            },
            seed,
            size: [
              between(0.42, 0.72, hashUnit(seed, 2)),
              between(0.025, 0.05, hashUnit(seed, 3)),
              SUNK,
            ],
          });
        }
      }
    }
  }

  return pavers;
};

/** How many slabs are laid at each place, and how far out they go. */
const TERRACE_SLABS = 16;
const TERRACE_REACH = 19;

const aboutPlaces = (): Paver[] => {
  const pavers: Paver[] = [];

  for (const [place, id] of PLACE_IDS.entries()) {
    for (let index = 0; index < TERRACE_SLABS; index += 1) {
      const seed = place * 100 + index + 4000;
      const round = ((index + hashUnit(seed, 1)) / TERRACE_SLABS) * 4 * Math.PI;
      const out = Math.sqrt((index + 0.5) / TERRACE_SLABS) * TERRACE_REACH;

      const at = {
        x: PLACES[id].x + Math.cos(round) * out,
        y: PLACES[id].y + Math.sin(round) * out,
      };

      if (coveShare(at) < 0.4 && inlandOf(at) > 6) {
        pavers.push({
          at,
          seed,
          size: [
            between(0.6, 1.05, hashUnit(seed, 2)),
            between(0.025, 0.055, hashUnit(seed, 3)),
            SUNK,
          ],
        });
      }
    }
  }

  return pavers;
};

/** Every paving stone on the island: those on the tracks, then the places'. */
export const PAVING: readonly Paver[] = [...alongTracks(), ...aboutPlaces()];

/** Lays the paving on the ground. */
export const pave = (site: Site): void => {
  for (const { at, seed, size } of PAVING) {
    const spot = toGround(at);

    ledge(
      site.solid,
      [spot.x, site.ground.heightAt(spot.x, spot.z), spot.z],
      size,
      seed
    );
  }
};

/** An outline as a loop of points, for asking what it lies over. */
const loopOf = (outline: Outline): Point[] =>
  outline.map(([x, z]) => ({ x, y: z }));

/** Whether two outlines on the ground lie over one another anywhere. */
export const overlapping = (one: Outline, other: Outline): boolean =>
  overlap(loopOf(one), loopOf(other));

/** A paving stone as it lies: its middle, its outline and how far it reaches. */
const LAID = PAVING.map(({ at, seed, size }) => {
  const [radius, thick] = size;
  const { x, z } = toGround(at);

  return {
    loop: loopOf(ledgeOutline([x, z], radius, seed)),
    reach: radius * LONGEST,
    thick,
    x,
    z,
  };
});

/** The middle of an outline, and how far from it its furthest corner is. */
const roundOf = (outline: Outline) => {
  const count = outline.length || 1;
  const x = outline.reduce((sum, [across]) => sum + across, 0) / count;
  const z = outline.reduce((sum, [, down]) => sum + down, 0) / count;

  return {
    reach: Math.max(
      0,
      ...outline.map(([across, down]) => Math.hypot(across - x, down - z))
    ),
    x,
    z,
  };
};

/** The corners of an outline, the points halfway between them, and its middle. */
const acrossIt = (outline: Outline, x: number, z: number): Point[] => [
  { x, y: z },
  ...outline.flatMap((corner, index) => {
    // The outline is closed, so the corner before the first is the last.
    const [beforeAcross, beforeDown] = outline.at(index - 1) ?? corner;
    const [across, down] = corner;

    return [
      { x: across, y: down },
      { x: (across + beforeAcross) / 2, y: (down + beforeDown) / 2 },
    ];
  }),
];

/** What something set down on the island rests on. */
export interface Rest {
  /** How high its underside lies, in metres: on the highest thing under it. */
  on: number;
  /**
   * How far below that the lowest of what is under it lies. Its sides go
   * that far down, so that no gap shows under it.
   */
  sunk: number;
}

/**
 * What a flat thing rests on when it is set down over an outline on the
 * ground. Under it is the ground, and the top of any paving stone that lies
 * there. It rests on the highest of that, so that nothing comes up through
 * it.
 */
export const restingOn = (ground: Ground, outline: Outline): Rest => {
  const { reach, x, z } = roundOf(outline);
  const loop = loopOf(outline);

  // Most stones are nowhere near, and are left out before any is looked at.
  const stones = LAID.flatMap((stone) =>
    Math.hypot(stone.x - x, stone.z - z) < stone.reach + reach
      ? [
          {
            loop: stone.loop,
            top: ground.heightAt(stone.x, stone.z) + stone.thick,
          },
        ]
      : []
  );

  const under = acrossIt(outline, x, z).map((point) =>
    Math.max(
      ground.heightAt(point.x, point.y),
      ...stones.flatMap((stone) =>
        isInside(stone.loop, point) ? [stone.top] : []
      )
    )
  );

  // A stone may reach in under it between the points looked at.
  const on = Math.max(
    ...under,
    ...stones.flatMap((stone) => (overlap(loop, stone.loop) ? [stone.top] : []))
  );

  return { on, sunk: on - Math.min(...under) };
};
