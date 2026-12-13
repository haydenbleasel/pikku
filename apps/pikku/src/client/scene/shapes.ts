import type { Point } from "../../world/map.ts";

/** Geometry for laying out the map's scenery. */

const midpoint = (a: Point, b: Point): Point => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/** How many straight pieces each corner of a rounded loop is made of. */
const SAMPLES_PER_CORNER = 10;

/**
 * A closed, rounded outline drawn inside the given corners, as a list of
 * points close enough together to look smooth.
 */
export const roundedLoop = (corners: readonly Point[]): Point[] => {
  const loop: Point[] = [];

  for (const [index, corner] of corners.entries()) {
    // The corners go round, so each has one before it and one after.
    const previous = corners.at(index - 1) ?? corner;
    const next = corners[(index + 1) % corners.length] ?? corner;
    const from = midpoint(previous, corner);
    const to = midpoint(corner, next);

    for (let step = 0; step < SAMPLES_PER_CORNER; step += 1) {
      const t = step / SAMPLES_PER_CORNER;
      const a = (1 - t) ** 2;
      const b = 2 * (1 - t) * t;
      const c = t ** 2;
      loop.push({
        x: a * from.x + b * corner.x + c * to.x,
        y: a * from.y + b * corner.y + c * to.y,
      });
    }
  }

  return loop;
};

/** Whether a point is inside a closed loop of points. */
export const isInside = (loop: readonly Point[], point: Point): boolean => {
  let inside = false;

  for (const [index, a] of loop.entries()) {
    // The loop is closed, so the point before the first is the last.
    const b = loop.at(index - 1) ?? a;
    const straddles = a.y > point.y !== b.y > point.y;

    if (
      straddles &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }

  return inside;
};

/** Which side of the line from a to b a point is on: its sign says which. */
const sideOf = (a: Point, b: Point, point: Point): number =>
  (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x);

/** Whether the piece from a to b and the piece from c to d cross. */
const cross = (a: Point, b: Point, c: Point, d: Point): boolean =>
  sideOf(a, b, c) * sideOf(a, b, d) < 0 &&
  sideOf(c, d, a) * sideOf(c, d, b) < 0;

/** Whether any side of one closed loop crosses any side of another. */
const sidesCross = (one: readonly Point[], other: readonly Point[]): boolean =>
  one.some((b, index) => {
    const a = one.at(index - 1) ?? b;

    return other.some((d, at) => cross(a, b, other.at(at - 1) ?? d, d));
  });

/**
 * Whether two closed loops of points lie over one another anywhere. Two
 * loops whose sides never cross overlap only if one is wholly inside the
 * other, and then any one of its points is.
 */
export const overlap = (
  one: readonly Point[],
  other: readonly Point[]
): boolean => {
  const [first] = one;
  const [start] = other;

  if (!(first && start)) {
    return false;
  }

  return (
    isInside(other, first) || isInside(one, start) || sidesCross(one, other)
  );
};

const distanceToSegment = (point: Point, a: Point, b: Point): number => {
  const lengthSquared = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;

  const along =
    lengthSquared === 0
      ? 0
      : ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) /
        lengthSquared;

  const t = Math.min(1, Math.max(0, along));

  return Math.hypot(
    point.x - (a.x + (b.x - a.x) * t),
    point.y - (a.y + (b.y - a.y) * t)
  );
};

/** How far a point is from the nearest part of a line through points. */
export const distanceToLine = (
  line: readonly Point[],
  point: Point,
  closed = false
): number => {
  let nearest = Infinity;

  for (const [index, b] of line.entries()) {
    const a = index === 0 && closed ? line.at(-1) : line[index - 1];

    if (a) {
      nearest = Math.min(nearest, distanceToSegment(point, a, b));
    }
  }

  return nearest;
};
