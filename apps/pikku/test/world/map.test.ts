import { describe, expect, it } from "bun:test";

import type { Point } from "../../src/world/map.ts";
import {
  PLACES,
  PLACE_IDS,
  findRoute,
  lineLength,
  pointAlong,
  routeDuration,
  routeLine,
} from "../../src/world/map.ts";

/** No two neighbouring points on a walked line should be further apart. */
const LONGEST_STEP = 40;

/** The biggest gap between two neighbouring points on a line. */
const longestStep = (line: readonly Point[]): number => {
  let longest = 0;

  for (const [index, point] of line.entries()) {
    const previous = line[index - 1];

    if (previous) {
      longest = Math.max(longest, lineLength([previous, point]));
    }
  }

  return longest;
};

describe("map", () => {
  it("connects every place to every other place", () => {
    for (const from of PLACE_IDS) {
      for (const to of PLACE_IDS) {
        const route = findRoute(from, to);
        expect(route[0]).toBe(from);
        expect(route.at(-1)).toBe(to);
      }
    }
  });

  it("takes the direct track between neighbours", () => {
    expect(findRoute("hollow", "patch")).toStrictEqual(["hollow", "patch"]);
  });

  it("goes through other places when there is no direct track", () => {
    const route = findRoute("hollow", "jetty");
    expect(route.length).toBeGreaterThan(2);
    expect(new Set(route).size).toBe(route.length);
  });

  it("draws each route as one unbroken line between its two ends", () => {
    for (const from of PLACE_IDS) {
      for (const to of PLACE_IDS) {
        const line = routeLine(findRoute(from, to));
        expect(line[0]).toMatchObject({ x: PLACES[from].x, y: PLACES[from].y });
        expect(line.at(-1)?.x).toBeCloseTo(PLACES[to].x);
        expect(line.at(-1)?.y).toBeCloseTo(PLACES[to].y);
        expect(longestStep(line)).toBeLessThan(LONGEST_STEP);
      }
    }
  });

  it("takes as long to walk back as to walk there", () => {
    const there = routeDuration(findRoute("cove", "lookout"));
    const back = routeDuration(findRoute("lookout", "cove"));
    expect(there).toBeGreaterThan(0);
    expect(back).toBe(there);
  });

  it("finds points along a line by how far along they are", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];

    expect(pointAlong(line, 0)).toStrictEqual({ x: 0, y: 0 });
    expect(pointAlong(line, 0.25)).toStrictEqual({ x: 5, y: 0 });
    expect(pointAlong(line, 0.75)).toStrictEqual({ x: 10, y: 5 });
    expect(pointAlong(line, 2)).toStrictEqual({ x: 10, y: 10 });
  });

  it("has a point for a line that goes nowhere, and for no line at all", () => {
    const spot = { x: 3, y: 4 };

    expect(pointAlong([spot, spot], 0.5)).toStrictEqual(spot);
    expect(pointAlong([spot], 1)).toStrictEqual(spot);
    expect(pointAlong([], 0.5)).toStrictEqual({ x: 0, y: 0 });
  });

  it("draws nothing between two places that no track joins", () => {
    // The Hollow and the Jetty are at opposite ends of the island.
    const apart = routeLine(["hollow", "jetty"]);
    const onward = routeLine(["hollow", "jetty", "cafe"]);

    expect(apart).toStrictEqual([PLACES.hollow]);
    expect(routeDuration(["hollow", "jetty"])).toBe(0);
    // The walk goes on from wherever a track next leads.
    expect(onward.slice(1)).toStrictEqual(
      routeLine(["jetty", "cafe"]).slice(1)
    );
  });
});
