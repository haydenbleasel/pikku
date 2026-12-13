import { describe, expect, it } from "bun:test";

import { createGround } from "../../../src/client/scene/ground.ts";
import { toGround } from "../../../src/client/scene/island.ts";
import {
  DRAWN_PER_PLACE,
  keptAt,
  layKept,
} from "../../../src/client/scene/kept.ts";
import type { Lying } from "../../../src/client/scene/kept.ts";
import { createForm } from "../../../src/client/scene/kit.ts";
import { GIFTS_AT } from "../../../src/client/scene/layout.ts";
import { PAVING, overlapping } from "../../../src/client/scene/paving.ts";
import { ledgeOutline } from "../../../src/client/scene/props.ts";
import { isInside } from "../../../src/client/scene/shapes.ts";
import type { GiftKind, GiftOnMap } from "../../../src/world/gifts.ts";
import { PLACE_IDS } from "../../../src/world/map.ts";
import type { PlaceId } from "../../../src/world/map.ts";

const ground = createGround();

/** So many things of one kind, kept at one place. */
const keptOf = (kind: GiftKind, place: PlaceId, count: number): GiftOnMap[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `${place}-${kind}-${index}`,
    kind,
    place,
    state: "kept" as const,
  }));

/** Every paving stone as it lies: its top, and its outline as a loop. */
const STONES = PAVING.map(({ at, seed, size }) => {
  const [radius, thick] = size;
  const { x, z } = toGround(at);

  return {
    loop: ledgeOutline([x, z], radius, seed).map(([across, down]) => ({
      x: across,
      y: down,
    })),
    top: ground.heightAt(x, z) + thick,
  };
});

/** How high what is under a spot comes: the ground, or a stone lying on it. */
const surfaceAt = (x: number, z: number): number =>
  Math.max(
    ground.heightAt(x, z),
    ...STONES.filter((stone) => isInside(stone.loop, { x, y: z })).map(
      (stone) => stone.top
    )
  );

/** How many spots across and along a kept thing are looked under. */
const LOOKS = 9;

/**
 * How far what is under a kept thing comes up past its underside, at the
 * worst of many spots all over the ground it covers.
 */
const comesThrough = ({ foot, rest }: Lying): number => {
  const [a = [0, 0], b = a, c = b, d = c] = foot;
  let worst = Number.NEGATIVE_INFINITY;

  for (let across = 0; across < LOOKS; across += 1) {
    for (let along = 0; along < LOOKS; along += 1) {
      const u = across / (LOOKS - 1);
      const v = along / (LOOKS - 1);

      const x =
        (a[0] * (1 - u) + b[0] * u) * (1 - v) + (d[0] * (1 - u) + c[0] * u) * v;

      const z =
        (a[1] * (1 - u) + b[1] * u) * (1 - v) + (d[1] * (1 - u) + c[1] * u) * v;

      worst = Math.max(worst, surfaceAt(x, z) - rest.on);
    }
  }

  return worst;
};

/** Six notes and then six pictures kept at every place, each as it lies. */
const EVERYWHERE = PLACE_IDS.flatMap((place) => [
  ...keptAt(ground, keptOf("note", place, DRAWN_PER_PLACE)),
  ...keptAt(ground, keptOf("picture", place, DRAWN_PER_PLACE)),
]);

/** The lowest and the highest point of a form. */
const spanOf = (positions: readonly number[]) => {
  let low = Number.POSITIVE_INFINITY;
  let top = Number.NEGATIVE_INFINITY;

  for (let index = 1; index < positions.length; index += 3) {
    low = Math.min(low, positions[index] ?? 0);
    top = Math.max(top, positions[index] ?? 0);
  }

  return { low, top };
};

describe("what Pikku kept", () => {
  it("is drawn only once it is kept, and six to a place at the most", () => {
    const waiting: GiftOnMap = {
      id: "waiting",
      kind: "note",
      place: "hollow",
      state: "waiting",
    };

    const gifts = [
      waiting,
      ...keptOf("note", "hollow", 8),
      ...keptOf("picture", "cafe", 2),
    ];

    expect(keptAt(ground, [])).toStrictEqual([]);
    expect(keptAt(ground, [waiting])).toStrictEqual([]);
    expect(keptAt(ground, gifts)).toHaveLength(DRAWN_PER_PLACE + 2);
  });

  it("lies where it lay the last time it was looked for", () => {
    const gifts = [
      ...keptOf("note", "shed", 3),
      ...keptOf("picture", "shed", 3),
    ];

    expect(keptAt(ground, gifts)).toStrictEqual(keptAt(ground, gifts));
    expect(keptAt(createGround(), gifts)).toStrictEqual(keptAt(ground, gifts));
  });

  it("never lies under the paving, nor in the ground", () => {
    const through = EVERYWHERE.map(comesThrough);

    // The ground is looked at in a few spots, and may rise a hair between.
    expect(EVERYWHERE).toHaveLength(PLACE_IDS.length * DRAWN_PER_PLACE * 2);
    expect(Math.max(...through)).toBeLessThan(0.01);
  });

  it("lies on a paving stone where its spot is paved", () => {
    // The second spot at the Hollow has a stone over it, a few fingers thick.
    const [, second] = keptAt(ground, keptOf("note", "hollow", 2));

    const overGround = second
      ? second.rest.on - ground.heightAt(second.x, second.z)
      : 0;

    expect(overGround).toBeGreaterThan(0.03);
    expect(second?.rest.sunk).toBe(0);
  });

  it("lies level almost everywhere, moved a little off its spot to", () => {
    const uneven = EVERYWHERE.filter(({ rest }) => rest.sunk > 0.03);

    expect(uneven.length).toBeLessThan(EVERYWHERE.length / 20);
  });

  it("keeps clear of whatever else was kept at its place", () => {
    const onOneAnother = PLACE_IDS.flatMap((place) => {
      const lying = keptAt(ground, keptOf("note", place, DRAWN_PER_PLACE));

      return lying.flatMap((one, index) =>
        lying
          .slice(index + 1)
          .filter((other) => overlapping(one.foot, other.foot))
      );
    });

    expect(onOneAnother).toStrictEqual([]);
  });

  it("stays within a step of where things are left at its place", () => {
    const strayed = PLACE_IDS.flatMap((place) => {
      const home = toGround(GIFTS_AT[place]);

      return keptAt(ground, keptOf("note", place, DRAWN_PER_PLACE)).filter(
        ({ x, z }) => Math.hypot(x - home.x, z - home.z) > 1.6
      );
    });

    expect(strayed).toStrictEqual([]);
  });
});

describe("a kept thing as it is drawn", () => {
  it("is a note lying flat, with its seal on top", () => {
    const gifts = keptOf("note", "hollow", 2);

    const highest = Math.max(
      ...keptAt(ground, gifts).map(({ rest }) => rest.on)
    );

    const form = createForm();

    layKept(form, ground, gifts);

    // An envelope three and a half centimetres thick, and a seal on it.
    expect(form.positions.length).toBeGreaterThan(0);
    expect(spanOf(form.positions).top).toBeCloseTo(highest + 0.035 + 0.012, 6);
  });

  it("is a picture standing in its frame, with a prop behind", () => {
    const gifts = keptOf("picture", "lookout", 1);
    const [lying] = keptAt(ground, gifts);
    const form = createForm();

    layKept(form, ground, gifts);

    const { low, top } = spanOf(form.positions);
    const on = lying?.rest.on ?? 0;

    expect(top).toBeCloseTo(on + 0.34, 6);
    expect(low).toBeLessThanOrEqual(on);
    expect(low).toBeGreaterThan(on - 0.2);
  });

  it("has its sides go down to uneven ground, but only a little way", () => {
    // Two and a half centimetres, and past that it hangs over a stone's edge.
    const drawn = PLACE_IDS.map((place) => {
      const gifts = keptOf("note", place, DRAWN_PER_PLACE);
      const form = createForm();

      layKept(form, ground, gifts);

      return {
        low: spanOf(form.positions).low,
        meant: Math.min(
          ...keptAt(ground, gifts).map(
            ({ rest }) => rest.on - Math.min(rest.sunk, 0.025)
          )
        ),
      };
    });

    const wrong = drawn.filter(
      ({ low, meant }) => Math.abs(low - meant) > 1e-9
    );

    expect(wrong).toStrictEqual([]);
    expect(EVERYWHERE.some(({ rest }) => rest.sunk > 0.025)).toBe(true);
    expect(EVERYWHERE.some(({ rest }) => rest.sunk > 0)).toBe(true);
  });
});
