import { describe, expect, it } from "bun:test";

import { BEES_A_HIVE, beesAbout } from "../../../src/client/scene/critters.ts";
import { createGround } from "../../../src/client/scene/ground.ts";
import { createGrowing } from "../../../src/client/scene/growth.ts";
import { toGround } from "../../../src/client/scene/island.ts";
import { tendPatch } from "../../../src/client/scene/leafy-patch.ts";
import { tendOrchard } from "../../../src/client/scene/orchard.ts";
import { growOrange } from "../../../src/client/scene/plants.ts";
import { createSite } from "../../../src/client/scene/site.ts";
import type { Site } from "../../../src/client/scene/site.ts";
import { HIVES } from "../../../src/client/scene/things.ts";
import type { Oranges } from "../../../src/world/year.ts";
import { yearOf } from "../../../src/world/year.ts";

const JANUARY = 0;
const APRIL = 3;
const JULY = 6;
const OCTOBER = 9;

const ground = createGround();

/** An orange tree at one time of the year, as the corners it is drawn with. */
const treeIn = (fruit: Oranges) => {
  const tree = createGrowing();
  growOrange(tree, [0, 0, 0], { fruit, height: 3, seed: 5 });

  return tree;
};

/** How much red there is to each corner of a form, on the whole. */
const redness = (colours: readonly number[]): number => {
  let red = 0;

  for (let index = 0; index < colours.length; index += 3) {
    red += (colours[index] ?? 0) - (colours[index + 1] ?? 0);
  }

  return red / (colours.length / 3);
};

/** The orchard's things, and the Patch, set out in a month. */
const setOutIn = (month: number, set: (site: Site) => void): Site => {
  const site = createSite(ground, yearOf(month));
  set(site);

  return site;
};

describe("the orange trees through the year", () => {
  it("are thick with blossom in spring, more of it than there is ever fruit", () => {
    const blossom = treeIn("blossom").positions.length;

    expect(blossom).toBeGreaterThan(treeIn("green").positions.length);
    expect(treeIn("green").positions).toHaveLength(
      treeIn("ripe").positions.length
    );
  });

  it("redden as the fruit turns and ripens", () => {
    const green = redness(treeIn("green").colours);
    const turning = redness(treeIn("turning").colours);
    const ripe = redness(treeIn("ripe").colours);

    expect(turning).toBeGreaterThan(green);
    expect(ripe).toBeGreaterThan(turning);
  });

  it("drop fruit in the grass only once it is ripe", () => {
    const ripe = setOutIn(JANUARY, tendOrchard).solid.positions.length;
    const green = setOutIn(JULY, tendOrchard).solid.positions.length;
    const blossom = setOutIn(APRIL, tendOrchard).solid.positions.length;

    expect(ripe).toBeGreaterThan(green);
    expect(blossom).toBe(green);
  });
});

describe("the Leafy Patch through the year", () => {
  it("has no gourds until summer, then small ones, then full grown", () => {
    const none = setOutIn(APRIL, tendPatch).solid.positions.length;
    const growing = setOutIn(JULY, tendPatch).solid.positions.length;
    const ripe = setOutIn(OCTOBER, tendPatch).solid.positions.length;

    expect(growing).toBeGreaterThan(none);
    expect(ripe).toBe(growing);
  });

  it("has flowers on the bushes in spring and berries in summer", () => {
    // In January there is neither, and no gourd vine either.
    const bare = setOutIn(JANUARY, tendPatch).growing.positions.length;
    const flower = setOutIn(APRIL, tendPatch).growing.positions.length;
    const fruit = setOutIn(JULY, tendPatch).growing.positions.length;

    expect(flower).toBeGreaterThan(bare);
    expect(fruit).toBeGreaterThan(bare);
    expect(fruit).not.toBe(flower);
  });
});

describe("the bees", () => {
  it("are about the hives in numbers, a few of them, or not at all", () => {
    expect(beesAbout(ground, "busy")).toHaveLength(
      HIVES.length * BEES_A_HIVE.busy
    );
    expect(beesAbout(ground, "few")).toHaveLength(HIVES.length);
    expect(beesAbout(ground, "quiet")).toHaveLength(0);
    expect(BEES_A_HIVE.busy).toBeGreaterThan(BEES_A_HIVE.few);
  });

  it("never fly far from a hive, or down into the grass", () => {
    for (const bee of beesAbout(ground, "busy")) {
      const [x, y, z] = bee.home;
      const [wide, , stray, bob] = bee.round;

      const off = Math.min(
        ...HIVES.map((hive) => {
          const spot = toGround(hive);

          return Math.hypot(spot.x - x, spot.z - z);
        })
      );

      expect(off + wide * (1 + stray)).toBeLessThan(1.6);
      expect(y - bob).toBeGreaterThan(ground.heightAt(x, z) + 0.25);
    }
  });
});
