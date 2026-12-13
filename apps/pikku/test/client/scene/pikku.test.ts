import { describe, expect, it } from "bun:test";

import { Box3, Mesh, MeshLambertMaterial, Object3D } from "three";

import { PIKKU_SIZE, createPikku } from "../../../src/client/scene/pikku.ts";
import type { Pikku, Stance } from "../../../src/client/scene/pikku.ts";
import type { ActivityKind } from "../../../src/world/activities.ts";

/** How long a frame lasts, in seconds. */
const FRAME = 1 / 60;

/** A minute and a little more, looked at about five times a second. */
const MINUTE = Array.from({ length: 300 }, (_, step) => step * 0.21);

/** Stands in for a part that is not there, so nothing is read off nothing. */
const MISSING = new Object3D();

/** How Pikku is holding itself, read off the parts Pikku is made of. */
interface Held {
  /** How far the body is off its standing height, and its roll and lean. */
  lift: number;
  roll: number;
  lean: number;
  /** The head: tipped to one side, turned, and nose up. */
  headTilt: number;
  headYaw: number;
  headPitch: number;
  /** How far forward each leg is swung, as an angle. */
  frontLeft: number;
  frontRight: number;
  hindLeft: number;
  hindRight: number;
  /** How open the eyes are, from a sliver to 1. */
  eyes: number;
  /** How far out each ear is held, as an angle. */
  leftEar: number;
  rightEar: number;
  /** How much taller than itself the breath makes the body, as a share. */
  breath: number;
}

const heldBy = ({ group }: Pikku): Held => {
  const [frame = MISSING] = group.children;

  const [
    torso = MISSING,
    frontLeft = MISSING,
    frontRight = MISSING,
    hindLeft = MISSING,
    hindRight = MISSING,
    head = MISSING,
  ] = frame.children;

  const [, eye = MISSING, , leftEar = MISSING, rightEar = MISSING] =
    head.children;

  return {
    breath: torso.scale.y - 1,
    eyes: eye.scale.y,
    frontLeft: frontLeft.rotation.z,
    frontRight: frontRight.rotation.z,
    headPitch: head.rotation.z,
    headTilt: head.rotation.x,
    headYaw: head.rotation.y,
    hindLeft: hindLeft.rotation.z,
    hindRight: hindRight.rotation.z,
    lean: frame.rotation.z,
    leftEar: leftEar.rotation.x,
    lift: frame.position.y,
    rightEar: rightEar.rotation.x,
    roll: frame.rotation.x,
  };
};

/**
 * How Pikku holds itself doing one thing, at each of a row of moments. No
 * time passes between them, so each is where Pikku would settle.
 */
const through = (
  kind: ActivityKind,
  stance: Stance,
  moments: readonly number[]
): Held[] => {
  const pikku = createPikku();

  return moments.map((seconds) => {
    pikku.update({ kind, slope: 0, stance }, seconds, 0);

    return heldBy(pikku);
  });
};

/** How Pikku holds itself doing one thing at one moment, settled into it. */
const holding = (
  kind: ActivityKind,
  stance: Stance,
  seconds: number,
  slope = 0
): Held => {
  const pikku = createPikku();
  pikku.update({ kind, slope, stance }, seconds, 0);

  return heldBy(pikku);
};

const least = (values: readonly number[]): number => Math.min(...values);
const most = (values: readonly number[]): number => Math.max(...values);

/** Every mesh Pikku is drawn with. */
const meshesOf = ({ group }: Pikku): Mesh[] => {
  const meshes: Mesh[] = [];

  group.traverse((part) => {
    if (part instanceof Mesh) {
      meshes.push(part);
    }
  });

  return meshes;
};

describe("Pikku as it is built", () => {
  it("stands on the ground at its own middle, with its nose along x", () => {
    const pikku = createPikku();
    pikku.group.updateMatrixWorld(true);
    const room = new Box3().setFromObject(pikku.group, true);

    expect(Math.abs(room.min.y)).toBeLessThan(0.02);
    // The head reaches further ahead of the legs than the rump does behind.
    expect(room.max.x).toBeGreaterThan(-room.min.x * 1.5);
    expect(room.max.z).toBeCloseTo(-room.min.z, 1);
  });

  it("is drawn a little smaller than it is built, and under a metre and a half long", () => {
    const pikku = createPikku();
    pikku.group.updateMatrixWorld(true);
    const room = new Box3().setFromObject(pikku.group, true);

    expect(pikku.group.scale.toArray()).toStrictEqual([
      PIKKU_SIZE,
      PIKKU_SIZE,
      PIKKU_SIZE,
    ]);
    expect(room.max.x - room.min.x).toBeGreaterThan(1.2);
    expect(room.max.x - room.min.x).toBeLessThan(1.5);
  });

  it("wears whatever its coat is dressed in, from its ears to its feet", () => {
    const given: MeshLambertMaterial[] = [];
    const dressed = new MeshLambertMaterial({ vertexColors: true });

    const pikku = createPikku((coat) => {
      given.push(coat);

      return dressed;
    });

    const meshes = meshesOf(pikku);

    // A body, a head, four legs and two ears, and the phone's case and its
    // stand. The eyes are not coat, and nor is the phone's screen.
    expect(meshes.filter((mesh) => mesh.material === dressed)).toHaveLength(10);
    expect(meshes).toHaveLength(15);
    expect(given).toHaveLength(3);
    expect(given.every((material) => material.vertexColors)).toBeTruthy();
  });
});

/** The phone, which is the last thing Pikku is built with. */
const phoneOf = ({ group }: Pikku): Object3D =>
  group.children.at(-1) ?? MISSING;

/** Where the middle of the phone's screen is, and how big the phone is drawn. */
const phoneAt = (pikku: Pikku) => {
  const phone = phoneOf(pikku);

  return {
    ahead: phone.position.x,
    size: phone.scale.x,
    up: phone.position.y,
    visible: phone.visible,
  };
};

/** How brightly a mesh glows by itself, in green, which the screen's light is. */
const glow = (mesh: Mesh | undefined): number =>
  mesh?.material instanceof MeshLambertMaterial
    ? mesh.material.emissiveIntensity * mesh.material.emissive.g
    : Number.NaN;

describe("the phone Pikku writes on", () => {
  it("is put away while Pikku does anything else", () => {
    for (const kind of ["idle", "browsing", "eat", "thinking"] as const) {
      const pikku = createPikku();
      pikku.update({ kind, slope: 0, stance: "standing" }, 3, 0);

      expect(phoneAt(pikku).visible).toBeFalsy();
    }
  });

  it("is out on the ground ahead of Pikku while Pikku writes, where its nose comes down", () => {
    const pikku = createPikku();
    pikku.update({ kind: "posting", slope: 0, stance: "standing" }, 3, 0);
    pikku.group.updateMatrixWorld(true);
    const room = new Box3().setFromObject(phoneOf(pikku), true);

    expect(phoneAt(pikku)).toStrictEqual({
      ahead: 0.82,
      size: 1,
      up: 0,
      visible: true,
    });
    // It rests on the ground, propped up: its near end down, its far end up.
    expect(Math.abs(room.min.y)).toBeLessThan(0.01);
    expect(room.max.y).toBeGreaterThan(0.08 * PIKKU_SIZE);
    expect(room.max.y).toBeLessThan(0.2 * PIKKU_SIZE);
    expect(room.min.x).toBeGreaterThan(0.6);
  });

  it("has a screen that is lit, on a case and a stand that take the light as Pikku does", () => {
    const [handset, screen, stand] = meshesOf(createPikku()).slice(-3);

    expect(glow(screen)).toBeGreaterThan(0.3);
    expect(glow(handset)).toBe(0);
    expect(glow(stand)).toBe(0);
    expect([handset?.castShadow, stand?.castShadow]).toStrictEqual([
      true,
      true,
    ]);
  });

  it("comes out and goes away over a moment, and not all at once", () => {
    const pikku = createPikku();
    const look = { slope: 0, stance: "standing" } as const;
    pikku.update({ ...look, kind: "posting" }, 0, FRAME);
    const coming = phoneAt(pikku).size;
    pikku.update({ ...look, kind: "posting" }, 1, 2);
    const out = phoneAt(pikku);
    pikku.update({ ...look, kind: "idle" }, 1, FRAME);
    const going = phoneAt(pikku);
    pikku.update({ ...look, kind: "idle" }, 3, 2);

    expect(coming).toBeGreaterThan(0);
    expect(coming).toBeLessThan(0.5);
    expect(out.size).toBeCloseTo(1, 3);
    expect(going.size).toBeLessThan(out.size);
    expect([going.visible, phoneAt(pikku).visible]).toStrictEqual([
      true,
      false,
    ]);
  });

  it("lies on the ground however steeply it climbs ahead", () => {
    const pikku = createPikku();
    pikku.update({ kind: "posting", slope: 0.2, stance: "standing" }, 3, 0);
    const up = phoneAt(pikku);
    pikku.update({ kind: "posting", slope: -0.2, stance: "standing" }, 3, 0);
    const down = phoneAt(pikku);

    // Ahead of Pikku the ground is higher by its slope, and so is the phone.
    expect(up.up / up.ahead).toBeCloseTo(0.2, 5);
    expect(down.up / down.ahead).toBeCloseTo(-0.2, 5);
    expect(phoneOf(pikku).rotation.z).toBeCloseTo(Math.atan(-0.2), 5);
  });
});

describe("how Pikku holds itself awake", () => {
  it("has its eyes open when the clock begins, and blinks now and then", () => {
    const [atFirst, blinking, after] = through(
      "idle",
      "standing",
      [0, 2.2, 2.4]
    );

    expect(atFirst?.eyes).toBe(1);
    expect(blinking?.eyes).toBeLessThan(0.1);
    expect(after?.eyes).toBe(1);
  });

  it("stands level with nothing to do, and looks about", () => {
    const idling = through("idle", "standing", MINUTE);
    const turns = idling.map((held) => held.headYaw);

    expect(most(turns)).toBeGreaterThan(0.3);
    expect(least(turns)).toBeLessThan(-0.3);
    expect(most(idling.map((held) => Math.abs(held.headPitch)))).toBe(0);
    expect(most(idling.map((held) => Math.abs(held.lift)))).toBe(0);
    expect(most(idling.map((held) => Math.abs(held.frontLeft)))).toBe(0);
  });

  it("lowers its head to eat, and lower still to drink", () => {
    const eating = through("eat", "standing", MINUTE);
    const drinking = through("drink", "standing", MINUTE);
    const bites = eating.map((held) => held.headPitch);
    const sips = drinking.map((held) => held.headPitch);

    expect(most(bites)).toBeLessThan(-0.6);
    expect(most(sips)).toBeLessThan(least(bites));
    // It nods as it chews, more than it does lapping at the water.
    expect(most(bites) - least(bites)).toBeGreaterThan(
      most(sips) - least(sips)
    );
    // The body tips forward to it, and further to reach the water.
    expect(eating[0]?.lean).toBeLessThan(0);
    expect(drinking[0]?.lean).toBeLessThan(eating[0]?.lean ?? 0);
  });

  it("bends its head to what it is making, and looks from side to side of it", () => {
    const tinkering = through("tinker", "standing", MINUTE);
    const making = through("making", "standing", MINUTE);
    const nods = tinkering.map((held) => held.headPitch);
    const turns = tinkering.map((held) => held.headYaw);

    expect(making).toStrictEqual(tinkering);
    expect(most(nods)).toBeLessThan(-0.2);
    expect(least(nods)).toBeGreaterThan(-0.4);
    expect(most(turns)).toBeGreaterThan(0.1);
    expect(least(turns)).toBeLessThan(-0.1);
  });

  it("cocks its head to listen, and bobs to what it hears", () => {
    const listening = through("listen", "standing", MINUTE);
    const tilts = listening.map((held) => held.headTilt);
    const lifts = listening.map((held) => held.lift);

    expect(most(tilts)).toBeGreaterThan(0.1);
    expect(least(tilts)).toBeLessThan(-0.1);
    // A bob is up off the feet and back, and never down into the ground.
    expect(least(lifts)).toBeGreaterThanOrEqual(0);
    expect(most(lifts)).toBeGreaterThan(0.01);
  });

  it("holds its head up to the screen, and tilts it only now and then", () => {
    const browsing = through("browsing", "standing", MINUTE);
    const tilts = browsing.map((held) => held.headTilt);
    const level = tilts.filter((tilt) => tilt === 0);

    expect(new Set(browsing.map((held) => held.headPitch)).size).toBe(1);
    expect(browsing[0]?.headPitch).toBeGreaterThan(0);
    expect(most(tilts)).toBeCloseTo(0.2);
    expect(least(tilts)).toBe(0);
    expect(level.length).toBeGreaterThan(tilts.length / 2);
  });

  it("bows its head to the phone, and prods at it with its nose every so often", () => {
    const writing = through("posting", "standing", MINUTE);
    const nods = writing.map((held) => held.headPitch);
    const still = nods.filter((nod) => nod === most(nods));

    // Lower than to what it is making, and not so low as to eat.
    expect(most(nods)).toBeLessThan(-0.5);
    expect(least(nods)).toBeGreaterThan(-0.8);
    expect(most(nods) - least(nods)).toBeCloseTo(0.07);
    expect(still.length).toBeGreaterThan(nods.length / 2);
    expect(writing[0]?.lean).toBeLessThan(0);
  });

  it("holds its head a little down over the counter to sort the post, and goes from one pile to the next", () => {
    const sorting = through("sort", "standing", MINUTE);
    const nods = sorting.map((held) => held.headPitch);
    const turns = sorting.map((held) => held.headYaw);
    const still = nods.filter((nod) => nod === most(nods));

    // Not so low as to what it is eating, and a dip to nose a letter across.
    expect(most(nods)).toBeCloseTo(-0.2);
    expect(least(nods)).toBeCloseTo(-0.28);
    expect(still.length).toBeGreaterThan(nods.length / 2);
    expect(most(turns)).toBeGreaterThan(0.3);
    expect(least(turns)).toBeLessThan(-0.3);
  });

  it("stands on all four feet at the counter, neither lifted nor leaning", () => {
    const sorting = through("sort", "standing", MINUTE);

    expect(most(sorting.map((held) => Math.abs(held.lift)))).toBe(0);
    expect(most(sorting.map((held) => Math.abs(held.lean)))).toBe(0);
    expect(most(sorting.map((held) => Math.abs(held.hindLeft)))).toBe(0);
  });

  it("keeps its nose down and looks about on a wander, as it does looking a thing over", () => {
    const wandering = through("wandering", "standing", MINUTE);
    const inspecting = through("inspecting", "standing", MINUTE);
    const turns = wandering.map((held) => held.headYaw);

    expect(inspecting).toStrictEqual(wandering);
    expect(most(wandering.map((held) => held.headPitch))).toBeLessThan(-0.2);
    expect(most(turns)).toBeCloseTo(0.5);
    expect(least(turns)).toBeCloseTo(-0.5);
  });

  it("lifts its head to gaze out, and looks along the horizon", () => {
    const gazing = through("gaze", "standing", MINUTE);
    const turns = gazing.map((held) => held.headYaw);

    expect(least(gazing.map((held) => held.headPitch))).toBeGreaterThan(0);
    expect(most(turns)).toBeGreaterThan(0.25);
    expect(least(turns)).toBeLessThan(-0.25);
  });

  it("lifts its head higher to greet the ferry, and bobs on its feet", () => {
    const greeting = through("greet", "standing", MINUTE);
    const gazing = holding("gaze", "standing", 0);
    const lifts = greeting.map((held) => held.lift);
    const tilts = greeting.map((held) => held.headTilt);

    expect(least(greeting.map((held) => held.headPitch))).toBeGreaterThan(
      gazing.headPitch
    );
    expect(least(lifts)).toBeGreaterThanOrEqual(0);
    expect(most(lifts)).toBeGreaterThan(0.02);
    expect(most(tilts)).toBeGreaterThan(0.05);
    expect(least(tilts)).toBeLessThan(-0.05);
  });

  it("rocks gently in the water as it paddles", () => {
    const paddling = through("paddle", "standing", MINUTE);
    const rolls = paddling.map((held) => held.roll);
    const lifts = paddling.map((held) => held.lift);

    expect(most(rolls)).toBeGreaterThan(0.015);
    expect(least(rolls)).toBeLessThan(-0.015);
    expect(most(lifts)).toBeGreaterThan(0.01);
    expect(least(lifts)).toBeLessThan(-0.01);
    expect(most(rolls.map((roll) => Math.abs(roll)))).toBeLessThan(0.03);
  });

  it("leans into a climb and back on the way down, and only so far", () => {
    const climbing = holding("idle", "standing", 0, 0.2);
    const steep = holding("idle", "standing", 0, 0.32);

    expect(climbing.lean).toBeCloseTo(Math.atan(0.2));
    expect(holding("idle", "standing", 0, -0.2).lean).toBeCloseTo(
      -Math.atan(0.2)
    );
    expect(steep.lean).toBeGreaterThan(climbing.lean);
    expect(holding("idle", "standing", 0, 5).lean).toBe(steep.lean);
    expect(holding("idle", "standing", 0, -5).lean).toBe(-steep.lean);
  });

  it("flicks its ears now and then, the one as the other", () => {
    const [flicked, atRest] = through("idle", "standing", [0, 1]);

    expect(atRest?.rightEar).toBeGreaterThan(0);
    expect(atRest?.leftEar).toBe(-(atRest?.rightEar ?? 0));
    expect(flicked?.rightEar).toBeGreaterThan((atRest?.rightEar ?? 0) + 0.3);
    expect(flicked?.leftEar).toBe(-(flicked?.rightEar ?? 0));
  });
});

describe("how Pikku sits", () => {
  const SITTING = ["watching", "thinking", "waiting", "writing"] as const;

  it("goes down on its haunches to watch, to think, to wait and to write a letter", () => {
    const sat = SITTING.map((kind) => holding(kind, "standing", 3));

    // Rump down and chest up, with the hind legs folded forward under it.
    expect(most(sat.map((held) => held.lift))).toBeLessThan(-0.05);
    expect(least(sat.map((held) => held.lean))).toBeGreaterThan(0.4);
    expect(least(sat.map((held) => held.hindLeft))).toBeGreaterThan(1);
    expect(least(sat.map((held) => held.hindRight))).toBeGreaterThan(1);
    // The front legs stay upright under a body that leans back.
    expect(
      most(sat.map((held) => Math.abs(held.frontLeft + held.lean)))
    ).toBeLessThan(1e-9);
  });

  it("follows the animals with its head, and holds it lower to think", () => {
    const watching = through("watching", "standing", MINUTE);
    const thinking = through("thinking", "standing", MINUTE);
    const waiting = through("waiting", "standing", MINUTE);
    const followed = watching.map((held) => held.headYaw);

    expect(most(followed) - least(followed)).toBeGreaterThan(0.5);
    expect(most(thinking.map((held) => held.headPitch))).toBeLessThan(
      least(waiting.map((held) => held.headPitch))
    );
    expect(most(waiting.map((held) => held.headPitch))).toBeLessThan(
      least(watching.map((held) => held.headPitch))
    );
  });

  it("bends its head to the page to write, lower than to wait, and follows each line along", () => {
    const writing = through("writing", "standing", MINUTE);
    const waiting = holding("waiting", "standing", 3);
    const nods = writing.map((held) => held.headPitch);
    const turns = writing.map((held) => held.headYaw);

    expect(most(nods)).toBeLessThan(waiting.headPitch - 0.15);
    expect(least(nods)).toBeGreaterThan(waiting.headPitch - 0.3);
    expect(most(turns)).toBeGreaterThan(0.1);
    expect(least(turns)).toBeLessThan(-0.1);
    expect(writing[0]?.lift).toBe(waiting.lift);
  });

  it("stops to think of the next line now and then, with its head to one side", () => {
    const tilts = through("writing", "standing", MINUTE).map(
      (held) => held.headTilt
    );

    const level = tilts.filter((tilt) => tilt === 0);

    expect(most(tilts)).toBeCloseTo(0.14);
    expect(least(tilts)).toBe(0);
    expect(level.length).toBeGreaterThan(tilts.length / 2);
  });

  it("does sat down what it would do standing, with the same turn of the head", () => {
    const standing = holding("gaze", "standing", 7);
    const sat = holding("gaze", "sat", 7);
    const waiting = holding("waiting", "standing", 7);

    expect(sat.headYaw).toBe(standing.headYaw);
    expect(sat.lean).toBe(waiting.lean);
    expect(sat.lift).toBe(waiting.lift);
    expect(sat.hindLeft).toBe(waiting.hindLeft);
    // The head is set against the lean of the body, and then as it was.
    expect(sat.headPitch - waiting.headPitch).toBeCloseTo(standing.headPitch);
  });

  it("is sat no lower for being told to sit to what is done sat down", () => {
    for (const kind of SITTING) {
      expect(holding(kind, "sat", 7)).toStrictEqual(
        holding(kind, "standing", 7)
      );
    }
  });

  it("still bobs to greet the ferry when it is sat down to it", () => {
    const greeting = through("greet", "sat", MINUTE);
    const waiting = holding("waiting", "standing", 0);
    const lifts = greeting.map((held) => held.lift);

    expect(least(lifts)).toBeGreaterThanOrEqual(waiting.lift);
    expect(most(lifts)).toBeGreaterThan(waiting.lift + 0.02);
  });
});

describe("how Pikku sleeps", () => {
  it("curls up on the ground with its legs folded away and its eyes shut", () => {
    const asleep = holding("sleeping", "curled", 5);

    expect(asleep.lift).toBeLessThan(-0.2);
    expect(
      Math.min(
        asleep.frontLeft,
        asleep.frontRight,
        asleep.hindLeft,
        asleep.hindRight
      )
    ).toBeGreaterThan(1);
    expect(asleep.eyes).toBeLessThan(0.1);
    // The head is laid down and turned in to its side.
    expect(asleep.headPitch).toBeLessThan(-0.3);
    expect(asleep.headYaw).toBeGreaterThan(0.2);
  });

  it("neither blinks, looks about nor flicks an ear in its sleep", () => {
    const asleep = through("sleeping", "curled", MINUTE);

    expect(new Set(asleep.map((held) => held.eyes)).size).toBe(1);
    expect(new Set(asleep.map((held) => held.headYaw)).size).toBe(1);
    expect(new Set(asleep.map((held) => held.rightEar)).size).toBe(1);
  });

  it("breathes in and out, and more deeply asleep than awake", () => {
    const asleep = through("sleeping", "curled", MINUTE);
    const awake = through("idle", "standing", MINUTE);
    const deep = asleep.map((held) => held.breath);
    const light = awake.map((held) => held.breath);

    expect(most(light)).toBeGreaterThan(0.01);
    expect(least(light)).toBeLessThan(-0.01);
    expect(most(deep)).toBeGreaterThan(most(light) * 2);
    expect(least(deep)).toBeLessThan(least(light) * 2);
  });

  it("lies level on a slope it would lean into standing", () => {
    expect(holding("idle", "standing", 0, 0.3).lean).toBeGreaterThan(0.25);
    expect(holding("sleeping", "curled", 0, 0.3).lean).toBeCloseTo(0);
  });
});

describe("how Pikku walks", () => {
  /** A moment at which a leg is as far forward as it swings. */
  const FULL_STRIDE = 1 / 6;

  it("swings its legs in diagonal pairs", () => {
    const striding = holding("walking", "walking", FULL_STRIDE);

    expect(striding.frontLeft).toBeGreaterThan(0.3);
    expect(striding.hindRight).toBeCloseTo(striding.frontLeft);
    expect(striding.frontRight).toBeCloseTo(-striding.frontLeft);
    expect(striding.hindLeft).toBeCloseTo(-striding.frontLeft);
  });

  it("takes a step and a half each second", () => {
    const [forward, back, again] = through("walking", "walking", [
      FULL_STRIDE,
      FULL_STRIDE + 1 / 3,
      FULL_STRIDE + 2 / 3,
    ]);

    expect(back?.frontLeft).toBeCloseTo(-(forward?.frontLeft ?? 0));
    expect(again?.frontLeft).toBeCloseTo(forward?.frontLeft ?? 0);
  });

  it("bobs and rolls with each step, with its head a little down", () => {
    const walking = through("walking", "walking", MINUTE);
    const lifts = walking.map((held) => held.lift);
    const rolls = walking.map((held) => held.roll);
    const nods = walking.map((held) => held.headPitch);

    expect(most(lifts)).toBeGreaterThan(0.01);
    expect(least(lifts)).toBeLessThan(-0.01);
    expect(most(rolls)).toBeGreaterThan(0.02);
    expect(least(rolls)).toBeLessThan(-0.02);
    expect(most(nods)).toBeLessThan(0);
  });

  it("gets into its stride over a few steps, and out of it again", () => {
    const pikku = createPikku();
    const walking = { kind: "walking", slope: 0, stance: "walking" } as const;
    pikku.update(walking, FULL_STRIDE, FRAME);
    const setOff = heldBy(pikku).frontLeft;

    // The clock is held where a leg is furthest forward, to watch it grow.
    for (let frame = 0; frame < 120; frame += 1) {
      pikku.update(walking, FULL_STRIDE, FRAME);
    }

    const striding = heldBy(pikku).frontLeft;
    pikku.update(
      { kind: "idle", slope: 0, stance: "standing" },
      FULL_STRIDE,
      FRAME
    );
    const stopping = heldBy(pikku).frontLeft;

    expect(setOff).toBeGreaterThan(0);
    expect(setOff).toBeLessThan(striding / 2);
    expect(stopping).toBeLessThan(striding);
    expect(stopping).toBeGreaterThan(striding / 2);
  });
});

describe("how Pikku changes what it is doing", () => {
  it("settles into a new way of holding itself, and does not snap to it", () => {
    const pikku = createPikku();
    const drinking = { kind: "drink", slope: 0, stance: "standing" } as const;
    pikku.update(drinking, 0, FRAME);
    const begun = heldBy(pikku).headPitch;

    for (let frame = 0; frame < 120; frame += 1) {
      pikku.update(drinking, 0, FRAME);
    }

    const settled = heldBy(pikku).headPitch;

    expect(begun).toBeLessThan(0);
    expect(begun).toBeGreaterThan(settled / 2);
    expect(settled).toBeCloseTo(holding("drink", "standing", 0).headPitch, 3);
  });

  it("shuts its eyes faster than it lies down", () => {
    const pikku = createPikku();
    const asleep = holding("sleeping", "curled", 0);
    pikku.update({ kind: "sleeping", slope: 0, stance: "curled" }, 0, FRAME);
    const dropping = heldBy(pikku);

    // How much of the way each has gone in one frame.
    const shut = (1 - dropping.eyes) / (1 - asleep.eyes);
    const down = dropping.lift / asleep.lift;

    expect(down).toBeGreaterThan(0);
    expect(shut).toBeLessThan(1);
    expect(shut).toBeGreaterThan(down * 2);
  });
});
