import { describe, expect, it } from "bun:test";

import {
  AdditiveBlending,
  DoubleSide,
  InstancedBufferGeometry,
  Mesh,
  Points,
  ShaderMaterial,
} from "three";
import type { BufferGeometry } from "three";

import {
  BEES_A_HIVE,
  beesAbout,
  createCritters,
} from "../../../src/client/scene/critters.ts";
import type { Critters, Flight } from "../../../src/client/scene/critters.ts";
import { createGround } from "../../../src/client/scene/ground.ts";
import { toMap } from "../../../src/client/scene/island.ts";
import { CARD_TIME_SECONDS, TAU } from "../../../src/client/scene/maths.ts";
import { lushAt, wetAt } from "../../../src/client/scene/meadow.ts";
import {
  BROOM,
  DAISY,
  LAVENDER,
  POPPY,
  hex,
} from "../../../src/client/scene/palette.ts";
import type { Rgb } from "../../../src/client/scene/palette.ts";
import { HIVES } from "../../../src/client/scene/things.ts";
import type { Bees } from "../../../src/world/year.ts";

/** How many butterflies, gulls and fireflies there are, all the year round. */
const BUTTERFLIES = 44;
const GULLS = 7;
const FIREFLIES = 110;

/** The colours a butterfly's wings come in: the flowers', and one of its own. */
const WINGS: readonly Rgb[] = [DAISY, BROOM, LAVENDER, POPPY, hex("#F6B26B")];

/** How far out a number may be once the graphics card's copy is read back. */
const ROUNDING = 1e-3;

/** The middle of a fine day, and the middle of a fine night. */
const NOON: Flight = {
  dark: 0,
  day: 1,
  light: [1, 0.95, 0.85],
  scale: 900,
  seconds: 12,
  weather: "clear",
};

const NIGHT: Flight = { ...NOON, dark: 1, day: 0, light: [0.2, 0.25, 0.4] };

/** What the critters are drawn as: everything with wings, and the fireflies. */
interface Drawn {
  wings: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  fireflies: Points<BufferGeometry, ShaderMaterial>;
}

const drawnOf = ({ group }: Critters): Drawn => {
  const [wings, fireflies] = group.children;

  if (!(
    wings instanceof Mesh &&
    wings.geometry instanceof InstancedBufferGeometry &&
    wings.material instanceof ShaderMaterial &&
    fireflies instanceof Points &&
    fireflies.material instanceof ShaderMaterial
  )) {
    throw new TypeError("The critters are not wings and then fireflies.");
  }

  return { fireflies, wings };
};

/** What a form keeps under a name, a row to each flier, light or corner. */
const rowsOf = (geometry: BufferGeometry, name: string): number[][] => {
  const held = geometry.getAttribute(name);
  const rows: number[][] = [];

  for (let index = 0; index < held.count; index += 1) {
    const row: number[] = [];

    for (let part = 0; part < held.itemSize; part += 1) {
      row.push(held.getComponent(index, part));
    }

    rows.push(row);
  }

  return rows;
};

/** Numbers as the graphics card keeps them, for telling one row from another. */
const kept = (numbers: readonly number[]): string =>
  numbers.map((number) => Math.fround(number)).join(",");

const ground = createGround();

/** How many fliers there are at a time of the year. */
const fliersWith = (bees: Bees): number =>
  drawnOf(createCritters(ground, bees)).wings.geometry.instanceCount;

/** How high over the ground a spot in the air is. */
const heightOver = ([x = 0, y = 0, z = 0]: readonly number[]): number =>
  y - ground.heightAt(x, z);

/** How thick the grass is under a spot in the air, and how damp. */
const lushUnder = ([x = 0, , z = 0]: readonly number[]): number =>
  lushAt(toMap(x, z));

const wetUnder = ([x = 0, , z = 0]: readonly number[]): number =>
  wetAt(toMap(x, z));

describe("what flies over the island", () => {
  const { wings } = drawnOf(createCritters(ground, "busy"));
  const homes = rowsOf(wings.geometry, "home");
  const rounds = rowsOf(wings.geometry, "round");
  const beats = rowsOf(wings.geometry, "wing");
  const tints = rowsOf(wings.geometry, "tint");
  const gullsEnd = BUTTERFLIES + GULLS;

  it("is the butterflies, the gulls and as many bees as the year has out", () => {
    expect(fliersWith("quiet")).toBe(BUTTERFLIES + GULLS);
    expect(fliersWith("few")).toBe(BUTTERFLIES + GULLS + HIVES.length);
    expect(fliersWith("busy")).toBe(
      BUTTERFLIES + GULLS + HIVES.length * BEES_A_HIVE.busy
    );
  });

  it("is drawn as one pair of wings, hinged along the body", () => {
    const corners = rowsOf(wings.geometry, "position");
    const tips = corners.filter(([across]) => across !== 0);
    const hinge = corners.filter(([across]) => across === 0);

    expect(corners).toHaveLength(6);
    expect(tips.map(([across]) => across)).toStrictEqual([1, -1]);
    expect(hinge).toHaveLength(4);
    expect(new Set(hinge.map((corner) => kept(corner))).size).toBe(2);
    expect(corners.every(([, up]) => up === 0)).toBeTruthy();
  });

  it("gives every flier a home, a round, a wing, a tint and a time of its own", () => {
    const count = wings.geometry.instanceCount;
    const times = rowsOf(wings.geometry, "phase").flat();

    expect(
      [homes, rounds, beats, tints].map((rows) => rows.length)
    ).toStrictEqual([count, count, count, count]);
    expect(new Set(times).size).toBe(count);
    expect(Math.min(...times)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...times)).toBeLessThanOrEqual(Math.fround(TAU));
  });

  it("keeps the butterflies half a metre over thick grass", () => {
    const butterflies = homes.slice(0, BUTTERFLIES);

    const astray = butterflies.filter(
      (home) =>
        Math.abs(heightOver(home) - 0.5) > ROUNDING || lushUnder(home) < 0.49
    );

    expect(butterflies).toHaveLength(BUTTERFLIES);
    expect(astray).toHaveLength(0);
  });

  it("gives the butterflies small quick wings, in the flowers' colours or amber", () => {
    const colours = new Set(WINGS.map((colour) => kept(colour)));

    const plain = tints
      .slice(0, BUTTERFLIES)
      .filter((tint) => !colours.has(kept(tint)));

    const spans = beats.slice(0, BUTTERFLIES).map(([span = 0]) => span);
    const quick = beats.slice(0, BUTTERFLIES).map(([, beat = 0]) => beat);

    expect(plain).toHaveLength(0);
    expect(Math.min(...spans)).toBeGreaterThan(0.06);
    expect(Math.max(...spans)).toBeLessThan(0.12);
    expect(Math.min(...quick)).toBeGreaterThanOrEqual(15);
  });

  it("sends the gulls wheeling high and wide, on long slow wings", () => {
    const gulls = beats.slice(BUTTERFLIES, gullsEnd);
    const heights = homes.slice(BUTTERFLIES, gullsEnd).map(([, up = 0]) => up);
    const widths = rounds.slice(BUTTERFLIES, gullsEnd).map(([out = 0]) => out);

    expect(heights).toHaveLength(GULLS);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(20);
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(18);
    expect(Math.min(...gulls.map(([span = 0]) => span))).toBeGreaterThan(0.6);
    expect(Math.max(...gulls.map(([, beat = 0]) => beat))).toBeLessThan(4);
  });

  it("has the gulls white, whatever colour the rest are", () => {
    const palest = tints
      .slice(BUTTERFLIES, gullsEnd)
      .map((tint) => Math.min(...tint));

    expect(palest).toHaveLength(GULLS);
    expect(Math.min(...palest)).toBeGreaterThan(0.85);
  });

  it("has the bees about the hives, each as the year sets it out", () => {
    const bees = beesAbout(ground, "busy");

    expect(homes.slice(gullsEnd).map((home) => kept(home))).toStrictEqual(
      bees.map((bee) => kept(bee.home))
    );
    expect(rounds.slice(gullsEnd).map((round) => kept(round))).toStrictEqual(
      bees.map((bee) => kept(bee.round))
    );
    expect(beats.slice(gullsEnd).map((beat) => kept(beat))).toStrictEqual(
      bees.map((bee) => kept(bee.wing))
    );
    expect(tints.slice(gullsEnd).map((tint) => kept(tint))).toStrictEqual(
      bees.map((bee) => kept(bee.tint))
    );
  });

  it("is seen from above and from below, wherever the camera looks", () => {
    expect(wings.material.side).toBe(DoubleSide);
    expect(wings.frustumCulled).toBeFalsy();
  });
});

describe("the fireflies", () => {
  const { fireflies } = drawnOf(createCritters(ground, "quiet"));
  const spots = rowsOf(fireflies.geometry, "position");

  it("are a hundred and ten lights, each flashing in a time of its own", () => {
    const times = rowsOf(fireflies.geometry, "phase").flat();

    expect(spots).toHaveLength(FIREFLIES);
    expect(new Set(times).size).toBe(FIREFLIES);
    expect(Math.min(...times)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...times)).toBeLessThanOrEqual(40);
  });

  it("keep to where it is damp, in grass thick enough to hide in", () => {
    const dry = spots.filter((spot) => wetUnder(spot) < 0.24);
    const bare = spots.filter((spot) => lushUnder(spot) < 0.29);

    expect(dry).toHaveLength(0);
    expect(bare).toHaveLength(0);
  });

  it("hang low over the grass, from knee high to head high", () => {
    const heights = spots.map((spot) => heightOver(spot));

    expect(Math.min(...heights)).toBeGreaterThan(0.35 - ROUNDING);
    expect(Math.max(...heights)).toBeLessThan(1.45 + ROUNDING);
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.8);
  });

  it("are light added to what is behind them, and drawn after it", () => {
    expect(fireflies.material.blending).toBe(AdditiveBlending);
    expect(fireflies.material.transparent).toBeTruthy();
    expect(fireflies.material.depthWrite).toBeFalsy();
    expect(fireflies.renderOrder).toBeGreaterThan(0);
    expect(fireflies.frustumCulled).toBeFalsy();
  });
});

describe("the critters through the day and the weather", () => {
  it("are butterflies and no fireflies in the middle of a fine day", () => {
    const critters = createCritters(ground, "few");
    const { fireflies, wings } = drawnOf(critters);
    critters.update(NOON);

    expect(wings.visible).toBeTruthy();
    expect(wings.material.uniforms.uOut?.value).toBe(1);
    expect(fireflies.visible).toBeFalsy();
    expect(fireflies.material.uniforms.uLit?.value).toBe(0);
  });

  it("are fireflies, with nothing on the wing, once it is dark", () => {
    const critters = createCritters(ground, "few");
    const { fireflies, wings } = drawnOf(critters);
    critters.update(NIGHT);

    expect(wings.visible).toBeFalsy();
    expect(wings.material.uniforms.uOut?.value).toBe(0);
    expect(fireflies.visible).toBeTruthy();
    expect(fireflies.material.uniforms.uLit?.value).toBe(1);
  });

  it("are both about at dusk, the wings folding as the lights come up", () => {
    const critters = createCritters(ground, "few");
    const { fireflies, wings } = drawnOf(critters);
    critters.update({ ...NOON, dark: 0.5, day: 0.6 });

    expect(wings.visible).toBeTruthy();
    expect(wings.material.uniforms.uOut?.value).toBeCloseTo(0.3, 10);
    expect(fireflies.visible).toBeTruthy();
    expect(fireflies.material.uniforms.uLit?.value).toBe(0.5);
  });

  it("fly in every weather but the rain", () => {
    const critters = createCritters(ground, "few");
    const { wings } = drawnOf(critters);

    const out = (["clear", "breezy", "hot", "rain"] as const).map((weather) => {
      critters.update({ ...NOON, weather });

      return wings.visible;
    });

    expect(out).toStrictEqual([true, true, true, false]);
    expect(wings.material.uniforms.uOut?.value).toBe(0);
  });

  it("glow on any night but a wet one, and come back when the rain stops", () => {
    const critters = createCritters(ground, "few");
    const { fireflies } = drawnOf(critters);

    const lit = (["clear", "rain", "breezy"] as const).map((weather) => {
      critters.update({ ...NIGHT, weather });

      return fireflies.visible;
    });

    expect(lit).toStrictEqual([true, false, true]);
    expect(fireflies.material.uniforms.uLit?.value).toBe(1);
  });

  it("fly on with the clock, in the light of the day", () => {
    const critters = createCritters(ground, "few");
    const { fireflies, wings } = drawnOf(critters);
    critters.update({ ...NOON, seconds: 3 });
    critters.update(NOON);

    expect(wings.material.uniforms.uTime?.value).toBe(NOON.seconds);
    expect(fireflies.material.uniforms.uTime?.value).toBe(NOON.seconds);
    expect(wings.material.uniforms.uLight?.value.toArray()).toStrictEqual([
      ...NOON.light,
    ]);
  });

  it("fly by a time that begins again on a page left open", () => {
    const critters = createCritters(ground, "few");
    const { fireflies, wings } = drawnOf(critters);
    critters.update({ ...NOON, seconds: CARD_TIME_SECONDS * 9 + 4.5 });

    expect(wings.material.uniforms.uTime?.value).toBe(4.5);
    expect(fireflies.material.uniforms.uTime?.value).toBe(4.5);
  });

  it("keep the fireflies the same size however the picture is sized", () => {
    const critters = createCritters(ground, "few");
    const { fireflies } = drawnOf(critters);
    critters.update({ ...NIGHT, scale: 640 });

    expect(fireflies.material.uniforms.uScale?.value).toBe(640);
  });

  it("let go of what they are drawn with when they are done with", () => {
    const critters = createCritters(ground, "few");
    const { fireflies, wings } = drawnOf(critters);
    const gone: string[] = [];

    wings.material.addEventListener("dispose", () => {
      gone.push("wings");
    });

    fireflies.material.addEventListener("dispose", () => {
      gone.push("fireflies");
    });

    critters.dispose();

    expect(gone).toStrictEqual(["wings", "fireflies"]);
  });
});
