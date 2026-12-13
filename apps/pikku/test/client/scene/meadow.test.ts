import { describe, expect, it } from "bun:test";

import { tuftsOn } from "../../../src/client/scene/grass.ts";
import { inlandOf, nearestOnTracks } from "../../../src/client/scene/ground.ts";
import { POOL } from "../../../src/client/scene/island.ts";
import { lushAt, wetAt } from "../../../src/client/scene/meadow.ts";
import { noise } from "../../../src/client/scene/noise.ts";
import { PLACES, PLACE_IDS } from "../../../src/world/map.ts";

describe("where things grow", () => {
  it("grows nothing in the sea, at a place or in the pool", () => {
    expect(lushAt({ x: 20, y: 20 })).toBe(0);
    expect(lushAt(POOL)).toBeCloseTo(0, 2);

    const trodden = PLACE_IDS.map((id) => lushAt(PLACES[id]));

    expect(Math.max(...trodden)).toBeLessThan(0.02);
  });

  it("is wettest by the pool and dry far from any water", () => {
    expect(wetAt(POOL)).toBe(1);
    expect(wetAt({ x: 700, y: 560 })).toBe(0);
  });

  it("is always a share between none and all", () => {
    const shares = Array.from({ length: 400 }, (_, index) =>
      lushAt({ x: (index % 20) * 50, y: Math.floor(index / 20) * 34 })
    );

    expect(Math.min(...shares)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...shares)).toBeLessThanOrEqual(1);
    expect(Math.max(...shares)).toBeGreaterThan(0.5);
  });
});

describe("the grass", () => {
  const tufts = tuftsOn();

  it("grows in tens of thousands of tufts", () => {
    expect(tufts.length).toBeGreaterThan(15_000);
    expect(tufts.length).toBeLessThan(80_000);
  });

  it("keeps off the tracks and back from the shore", () => {
    const onTrack = tufts.filter((tuft) => nearestOnTracks(tuft).distance < 4);
    const inSea = tufts.filter((tuft) => inlandOf(tuft) < 2);

    expect(onTrack).toStrictEqual([]);
    expect(inSea).toStrictEqual([]);
  });

  it("is spread over the island whatever share of it is grown", () => {
    const some = tufts.slice(0, Math.floor(tufts.length * 0.3));
    const west = some.filter((tuft) => tuft.x < 500).length;

    expect(west / some.length).toBeGreaterThan(0.25);
    expect(west / some.length).toBeLessThan(0.75);
  });
});

describe("unevenness", () => {
  it("is the same every time, stays in range and changes smoothly", () => {
    const here = noise(3.2, 7.7, 4);

    expect(noise(3.2, 7.7, 4)).toBe(here);
    expect(here).toBeGreaterThanOrEqual(0);
    expect(here).toBeLessThanOrEqual(1);
    expect(Math.abs(noise(3.21, 7.7, 4) - here)).toBeLessThan(0.05);
  });
});
