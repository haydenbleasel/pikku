import { describe, expect, it } from "bun:test";

import { createGround } from "../../../src/client/scene/ground.ts";
import { toGround } from "../../../src/client/scene/island.ts";
import { boxOutline } from "../../../src/client/scene/kit.ts";
import { GIFTS_AT } from "../../../src/client/scene/layout.ts";
import {
  PAVING,
  overlapping,
  pave,
  restingOn,
} from "../../../src/client/scene/paving.ts";
import { ledgeOutline } from "../../../src/client/scene/props.ts";
import { isInside } from "../../../src/client/scene/shapes.ts";
import { createSite } from "../../../src/client/scene/site.ts";
import { PLACE_IDS } from "../../../src/world/map.ts";
import { yearOf } from "../../../src/world/year.ts";

const ground = createGround();

/** Every paving stone as it lies: its middle, its top, and its outline. */
const STONES = PAVING.map(({ at, seed, size }) => {
  const [radius, thick] = size;
  const { x, z } = toGround(at);
  const outline = ledgeOutline([x, z], radius, seed);

  return {
    loop: outline.map(([across, down]) => ({ x: across, y: down })),
    outline,
    top: ground.heightAt(x, z) + thick,
    x,
    z,
  };
});

/** A tile a hand across, set down at a spot. */
const tileAt = (x: number, z: number): ReturnType<typeof boxOutline> =>
  boxOutline([x, z], [0.2, 0.2], 0.3);

/** How high the highest stone is that lies over a spot, or as low as can be. */
const stoneOver = (x: number, z: number): number =>
  Math.max(
    Number.NEGATIVE_INFINITY,
    ...STONES.filter((stone) => isInside(stone.loop, { x, y: z })).map(
      (stone) => stone.top
    )
  );

describe("the island's paving", () => {
  it("is laid along the tracks and about the places", () => {
    const thicknesses = PAVING.map(({ size }) => size[1]);

    expect(PAVING.length).toBeGreaterThan(PLACE_IDS.length * 8);
    expect(Math.min(...thicknesses)).toBeGreaterThanOrEqual(0.025);
    expect(Math.max(...thicknesses)).toBeLessThanOrEqual(0.055);
  });

  it("is built as a stone for each", () => {
    const site = createSite(ground, yearOf(0));

    pave(site);

    // Every stone has six sides at the least, and each side two facets.
    expect(site.solid.positions.length).toBeGreaterThan(PAVING.length * 108);
    expect(site.solid.colours).toHaveLength(site.solid.positions.length);
  });
});

describe("something set down on the island", () => {
  it("rests on top of a paving stone, in the middle of one", () => {
    const rests = STONES.map((stone) => ({
      rest: restingOn(ground, tileAt(stone.x, stone.z)),
      stone,
    }));

    const under = rests.filter(({ rest, stone }) => rest.on < stone.top);
    const onIt = rests.filter(({ rest, stone }) => rest.on === stone.top);

    // A few stones have a higher one lying over their middle.
    expect(under).toStrictEqual([]);
    expect(onIt.length).toBeGreaterThan(STONES.length / 2);
    expect(onIt.filter(({ rest }) => rest.sunk !== 0)).toStrictEqual([]);
  });

  it("is never under a stone or in the ground, across the edge of one", () => {
    // A tile on a corner of every stone: half on it and half off.
    const rests = STONES.flatMap((stone) =>
      stone.outline.slice(0, 1).map(([x, z]) => ({
        outline: tileAt(x, z),
        rest: restingOn(ground, tileAt(x, z)),
        stone,
      }))
    );

    const underItsStone = rests.filter(
      ({ rest, stone }) => rest.on < stone.top
    );

    const underAnother = rests.filter(({ outline, rest }) =>
      outline.some(([x, z]) => stoneOver(x, z) > rest.on)
    );

    const inTheGround = rests.filter(({ outline, rest }) =>
      outline.some(([x, z]) => ground.heightAt(x, z) > rest.on)
    );

    expect(rests).toHaveLength(STONES.length);
    expect(underItsStone).toStrictEqual([]);
    expect(underAnother).toStrictEqual([]);
    expect(inTheGround).toStrictEqual([]);
  });

  it("says how far down the lowest of what is under it lies", () => {
    const rests = STONES.flatMap((stone) =>
      stone.outline.slice(0, 1).map(([x, z]) => ({
        outline: tileAt(x, z),
        rest: restingOn(ground, tileAt(x, z)),
      }))
    );

    // Its sides never go below the lowest thing under one of its corners.
    const tooFar = rests.filter(({ outline, rest }) => {
      const lowest = Math.min(
        ...outline.map(([x, z]) =>
          Math.max(ground.heightAt(x, z), stoneOver(x, z))
        )
      );

      return rest.on - rest.sunk > lowest + 1e-9;
    });

    expect(rests.filter(({ rest }) => rest.sunk < 0)).toStrictEqual([]);
    expect(rests.some(({ rest }) => rest.sunk > 0.01)).toBe(true);
    expect(tooFar).toStrictEqual([]);
  });

  it("rests on the ground where there is no stone", () => {
    // Nothing is laid about the cove, which is sand.
    const { x, z } = toGround(GIFTS_AT.cove);
    const outline = tileAt(x, z);
    const rest = restingOn(ground, outline);

    const heights = outline.map(([across, down]) =>
      ground.heightAt(across, down)
    );

    expect(outline.some(([across, down]) => stoneOver(across, down) > 0)).toBe(
      false
    );
    expect(rest.on).toBeGreaterThanOrEqual(Math.max(...heights));
    expect(rest.on - rest.sunk).toBeLessThanOrEqual(Math.min(...heights));
    expect(rest.sunk).toBeLessThan(0.05);
  });
});

describe("two outlines on the ground", () => {
  it("lie over one another only where they meet", () => {
    expect(overlapping(tileAt(0, 0), tileAt(0.1, 0.1))).toBe(true);
    expect(overlapping(tileAt(0, 0), tileAt(0.5, 0))).toBe(false);
    expect(overlapping(tileAt(0, 0), [])).toBe(false);
  });
});
