/**
 * The island: its places and the tracks between them. This is static data
 * shared by the server, which uses it to move Pikku, and the viewer, which
 * uses it to draw the map. Between places Pikku walks along the tracks, and
 * leaves them only to wander out to a landmark and back.
 */

export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 680;

/**
 * How far Pikku travels in one second, in map units. It is an amble: the
 * longest walk on the island takes a little over three minutes.
 */
export const WALK_SPEED = 4;

export const PLACE_IDS = [
  "hollow",
  "patch",
  "lookout",
  "soak",
  "shed",
  "cafe",
  "jetty",
  "cove",
  "office",
] as const;

export type PlaceId = (typeof PLACE_IDS)[number];

const KNOWN_PLACES = new Set<string>(PLACE_IDS);

/** Whether a word is the id of a place on the island. */
export const isPlaceId = (value: string): value is PlaceId =>
  KNOWN_PLACES.has(value);

export interface Point {
  x: number;
  y: number;
}

export interface Place extends Point {
  id: PlaceId;
  name: string;
  /** What the place is, in a few words. */
  blurb: string;
  /**
   * Whether there is something to get under here: a roof, a tarp or a
   * parasol. Under it the weather barely touches Pikku's comfort.
   */
  sheltered: boolean;
}

export const PLACES: Readonly<Record<PlaceId, Place>> = {
  cove: {
    blurb: "A quiet curve of sand with shallow, clear water.",
    id: "cove",
    name: "the Cove",
    sheltered: true,
    x: 300,
    y: 520,
  },
  hollow: {
    blurb: "Home. A snug hollow under the tea-trees.",
    id: "hollow",
    name: "the Hollow",
    sheltered: true,
    x: 215,
    y: 300,
  },
  jetty: {
    blurb: "Where the ferry comes in and visitors step ashore.",
    id: "jetty",
    name: "the Jetty",
    sheltered: false,
    x: 850,
    y: 560,
  },
  lookout: {
    blurb: "The top of the hill. You can see the whole island.",
    id: "lookout",
    name: "the Lookout",
    sheltered: true,
    x: 590,
    y: 120,
  },
  cafe: {
    blurb:
      "A table out the front, a radio on the counter and an old computer round the side.",
    id: "cafe",
    name: "the Cafe",
    sheltered: true,
    x: 760,
    y: 420,
  },
  office: {
    blurb:
      "A little post office above the south shore, with a counter under its porch and a letterbox out the front.",
    id: "office",
    name: "the Post Office",
    sheltered: true,
    x: 548,
    y: 590,
  },
  patch: {
    blurb:
      "A patch of soft green leaves and berry bushes, with a pot on the fire. Good for eating.",
    id: "patch",
    name: "the Leafy Patch",
    sheltered: false,
    x: 400,
    y: 215,
  },
  shed: {
    blurb:
      "A shed with a tiled roof, open at the front, full of odds and ends for making things.",
    id: "shed",
    name: "the Shed",
    sheltered: true,
    x: 700,
    y: 270,
  },
  soak: {
    blurb: "A freshwater pool in the middle of the island.",
    id: "soak",
    name: "the Soak",
    sheltered: false,
    x: 500,
    y: 370,
  },
};

interface Track {
  from: PlaceId;
  to: PlaceId;
  /** Points the track bends through on its way. */
  via: readonly Point[];
}

const TRACKS: readonly Track[] = [
  { from: "hollow", to: "patch", via: [{ x: 300, y: 235 }] },
  { from: "hollow", to: "cove", via: [{ x: 225, y: 420 }] },
  { from: "patch", to: "lookout", via: [{ x: 490, y: 150 }] },
  { from: "patch", to: "soak", via: [{ x: 465, y: 290 }] },
  { from: "soak", to: "cove", via: [{ x: 400, y: 460 }] },
  { from: "soak", to: "shed", via: [{ x: 610, y: 330 }] },
  { from: "soak", to: "cafe", via: [{ x: 640, y: 410 }] },
  { from: "shed", to: "lookout", via: [{ x: 665, y: 180 }] },
  { from: "shed", to: "cafe", via: [{ x: 745, y: 345 }] },
  { from: "cafe", to: "jetty", via: [{ x: 815, y: 490 }] },
  { from: "cove", to: "office", via: [{ x: 450, y: 580 }] },
  { from: "office", to: "jetty", via: [{ x: 650, y: 590 }] },
];

/** How many straight pieces each bend of a track is drawn and walked as. */
const SAMPLES_PER_BEND = 12;

const distance = (a: Point, b: Point): number =>
  Math.hypot(b.x - a.x, b.y - a.y);

/** The length of a line through the given points. */
export const lineLength = (points: readonly Point[]): number => {
  let total = 0;

  for (const [index, point] of points.entries()) {
    const previous = points[index - 1];

    if (previous) {
      total += distance(previous, point);
    }
  }

  return total;
};

/** One coordinate of a Catmull-Rom spline between `b` and `c`. */
const spline = (a: number, b: number, c: number, d: number, t: number) => {
  const t2 = t * t;
  const t3 = t2 * t;

  return (
    0.5 *
    (2 * b +
      (c - a) * t +
      (2 * a - 5 * b + 4 * c - d) * t2 +
      (3 * b - a - 3 * c + d) * t3)
  );
};

/** A smooth line that passes through every one of the given points. */
const smooth = (points: readonly Point[]): Point[] => {
  const line: Point[] = points.slice(0, 1);

  for (const [index, c] of points.entries()) {
    const b = points[index - 1];

    // The first point has no bend leading up to it.
    if (!b) {
      continue;
    }

    const a = points[index - 2] ?? b;
    const d = points[index + 1] ?? c;

    for (let step = 1; step <= SAMPLES_PER_BEND; step += 1) {
      const t = step / SAMPLES_PER_BEND;
      line.push({
        x: spline(a.x, b.x, c.x, d.x, t),
        y: spline(a.y, b.y, c.y, d.y, t),
      });
    }
  }

  return line;
};

interface TrackLine {
  from: PlaceId;
  to: PlaceId;
  points: readonly Point[];
  length: number;
}

/** Every track as a smooth line, for drawing the map. */
export const TRACK_LINES: readonly TrackLine[] = TRACKS.map((track) => {
  const points = smooth([PLACES[track.from], ...track.via, PLACES[track.to]]);

  return {
    from: track.from,
    length: lineLength(points),
    points,
    to: track.to,
  };
});

const trackBetween = (from: PlaceId, to: PlaceId): TrackLine | undefined =>
  TRACK_LINES.find(
    (line) =>
      (line.from === from && line.to === to) ||
      (line.from === to && line.to === from)
  );

const neighbours = (place: PlaceId): PlaceId[] =>
  TRACK_LINES.flatMap((line) => {
    if (line.from === place) {
      return [line.to];
    }

    return line.to === place ? [line.from] : [];
  });

/**
 * The shortest way from one place to another along the tracks, as the list of
 * places passed through, starting with `from` and ending with `to`.
 */
export const findRoute = (from: PlaceId, to: PlaceId): PlaceId[] => {
  const best = new Map<PlaceId, number>([[from, 0]]);
  const cameFrom = new Map<PlaceId, PlaceId>();
  const unvisited = new Set<PlaceId>(PLACE_IDS);

  while (unvisited.size > 0) {
    let current: PlaceId | undefined;

    for (const place of unvisited) {
      const known = best.get(place);

      if (
        known !== undefined &&
        (current === undefined || known < (best.get(current) ?? Infinity))
      ) {
        current = place;
      }
    }

    if (current === undefined || current === to) {
      break;
    }

    unvisited.delete(current);

    for (const next of neighbours(current)) {
      const length = trackBetween(current, next)?.length ?? Infinity;
      const candidate = (best.get(current) ?? Infinity) + length;

      if (candidate < (best.get(next) ?? Infinity)) {
        best.set(next, candidate);
        cameFrom.set(next, current);
      }
    }
  }

  const route: PlaceId[] = [to];
  let step = cameFrom.get(to);

  while (step !== undefined) {
    route.unshift(step);
    step = cameFrom.get(step);
  }

  return route;
};

/** The line Pikku walks along for a route, as map points. */
export const routeLine = (route: readonly PlaceId[]): Point[] => {
  const [first] = route;

  if (first === undefined) {
    return [];
  }

  const line: Point[] = [PLACES[first]];

  for (const [index, place] of route.entries()) {
    const previous = route[index - 1];

    if (previous === undefined) {
      continue;
    }

    const track = trackBetween(previous, place);

    if (!track) {
      continue;
    }

    const points =
      track.from === previous ? track.points : track.points.toReversed();

    line.push(...points.slice(1));
  }

  return line;
};

/** How long a route takes to walk, in milliseconds. */
export const routeDuration = (route: readonly PlaceId[]): number => {
  const MS_PER_SECOND = 1000;

  return Math.round(
    (lineLength(routeLine(route)) / WALK_SPEED) * MS_PER_SECOND
  );
};

/**
 * The point a given fraction of the way along a line, where 0 is the start
 * and 1 is the end.
 */
export const pointAlong = (
  points: readonly Point[],
  fraction: number
): Point => {
  const [first] = points;
  const last = points.at(-1);

  if (!(first && last)) {
    return { x: 0, y: 0 };
  }

  if (fraction <= 0) {
    return first;
  }

  let remaining = lineLength(points) * Math.min(fraction, 1);

  for (const [index, point] of points.entries()) {
    const previous = points[index - 1];

    if (!previous) {
      continue;
    }

    const length = distance(previous, point);

    if (remaining <= length && length > 0) {
      const t = remaining / length;

      return {
        x: previous.x + (point.x - previous.x) * t,
        y: previous.y + (point.y - previous.y) * t,
      };
    }

    remaining -= length;
  }

  return last;
};
